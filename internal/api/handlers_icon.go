package api

import (
	"net/http"
	"strings"

	"apkbuilder/internal/icon"

	"github.com/gin-gonic/gin"
)

// HandleIconUpload receives a custom app logo, enforces byte-sniffed MIME, size, and dimension limits,
// and stores it in temporary staging until a build consumes it.
func (h *Handlers) HandleIconUpload(c *gin.Context) {
	// Cap total multipart body to 5 MB + 512 KB overhead to avoid memory spikes
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, icon.MaxIconBytes+512*1024)

	file, err := c.FormFile("icon")
	if err != nil {
		if strings.Contains(err.Error(), "http: request body too large") {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Image exceeds maximum allowed size of 5 MB"})
			return
		}
		c.JSON(http.StatusBadRequest, gin.H{"error": "File upload 'icon' is required: " + err.Error()})
		return
	}

	if file.Size > icon.MaxIconBytes {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Image exceeds maximum allowed size of 5 MB"})
		return
	}

	src, err := file.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read uploaded icon"})
		return
	}
	defer src.Close()

	uploaded, err := h.iconStore.SaveUpload(src, file.Filename)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"id":           uploaded.ID,
		"filename":     uploaded.Filename,
		"content_type": uploaded.ContentType,
		"width":        uploaded.Width,
		"height":       uploaded.Height,
		"size":         uploaded.Size,
		"message":      "Custom app icon uploaded and validated",
	})
}

// HandleIconDelete removes a staged custom app icon before a build starts.
func (h *Handlers) HandleIconDelete(c *gin.Context) {
	id := strings.TrimSpace(c.Param("id"))
	if id == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Missing icon ID"})
		return
	}
	if err := h.iconStore.Delete(id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Staged app icon removed"})
}
