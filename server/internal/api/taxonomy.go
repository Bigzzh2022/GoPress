package api

import (
	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

func (s *Server) tags(c *gin.Context) {
	response.OK(c, s.content.Tags())
}

func (s *Server) categories(c *gin.Context) {
	response.OK(c, s.content.Categories())
}
