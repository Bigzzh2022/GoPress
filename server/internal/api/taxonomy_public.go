package api

import (
	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

func (s *Server) tags(c *gin.Context) {
	terms, err := s.publicTerms(tagKind)
	if err != nil {
		s.log.Error("public tags", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, terms)
}

func (s *Server) categories(c *gin.Context) {
	terms, err := s.publicTerms(categoryKind)
	if err != nil {
		s.log.Error("public categories", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, terms)
}
