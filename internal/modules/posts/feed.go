package posts

import (
	"context"
	"encoding/xml"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"gopress/internal/model"
)

const feedItemCount = 50

type rssFeed struct {
	XMLName xml.Name   `xml:"rss"`
	Version string     `xml:"version,attr"`
	Channel rssChannel `xml:"channel"`
}

type rssChannel struct {
	XMLName       xml.Name  `xml:"channel"`
	Title         string    `xml:"title"`
	Link          string    `xml:"link"`
	Description   string    `xml:"description"`
	Language      string    `xml:"language,omitempty"`
	LastBuildDate string    `xml:"lastBuildDate"`
	Items         []rssItem `xml:"item"`
}

type rssItem struct {
	Title       string `xml:"title"`
	Link        string `xml:"link"`
	Description string `xml:"description"`
	PubDate     string `xml:"pubDate"`
	GUID        string `xml:"guid"`
	Category    string `xml:"category,omitempty"`
}

// SiteSettings returns the single site settings row used by the public feed.
func (s *Service) SiteSettings(ctx context.Context) (model.SiteSetting, error) {
	var setting model.SiteSetting
	err := s.db.WithContext(ctx).First(&setting, 1).Error
	return setting, err
}

func requestBaseURL(c *gin.Context) string {
	scheme := "http"
	if c.Request.TLS != nil {
		scheme = "https"
	}
	if forwarded := c.GetHeader("X-Forwarded-Proto"); forwarded != "" {
		scheme = forwarded
	}
	return scheme + "://" + c.Request.Host
}

// PublicFeed serves an RSS 2.0 document with the latest published posts so
// readers can subscribe with a standard feed reader.
func (h *Handler) PublicFeed(c *gin.Context) {
	key := h.cache.PublicKey(c, "posts:feed", "all")
	var cached string
	if h.cache.GetJSON(c, key, &cached) {
		h.serveFeed(c, cached)
		return
	}
	items, _, err := h.service.List(c, ListParams{Page: 1, PageSize: feedItemCount}, true)
	if err != nil {
		handleError(c, err)
		return
	}
	setting, err := h.service.SiteSettings(c)
	if err != nil {
		handleError(c, err)
		return
	}

	base := requestBaseURL(c)
	siteName := setting.SiteName
	if siteName == "" {
		siteName = "GoPress"
	}
	siteDescription := setting.SiteDescription
	if siteDescription == "" {
		siteDescription = setting.SiteTagline
	}

	feed := rssFeed{
		Version: "2.0",
		Channel: rssChannel{
			Title:         siteName,
			Link:          base + "/",
			Description:   siteDescription,
			Language:      "zh-CN",
			LastBuildDate: time.Now().UTC().Format(time.RFC1123Z),
		},
	}
	for _, post := range items {
		if post.PublishedAt == nil {
			continue
		}
		link := base + "/posts/" + post.Slug
		item := rssItem{
			Title: post.Title, Link: link, Description: post.Excerpt,
			PubDate: post.PublishedAt.UTC().Format(time.RFC1123Z), GUID: link,
		}
		if post.Category != nil {
			item.Category = post.Category.Name
		}
		feed.Channel.Items = append(feed.Channel.Items, item)
	}

	body, err := xml.MarshalIndent(feed, "", "  ")
	if err != nil {
		handleError(c, err)
		return
	}
	rendered := xml.Header + string(body)
	h.cache.SetJSON(c, key, rendered)
	h.serveFeed(c, rendered)
}

func (h *Handler) serveFeed(c *gin.Context, body string) {
	c.Data(http.StatusOK, "application/rss+xml; charset=utf-8", []byte(body))
}
