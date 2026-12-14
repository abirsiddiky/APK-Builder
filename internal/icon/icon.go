package icon

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	"image/color"
	_ "image/jpeg"
	"image/png"
	"io"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/disintegration/imaging"
	_ "golang.org/x/image/webp"
)

const (
	MaxIconBytes     = 5 * 1024 * 1024 // 5 MB
	MinIconDimension = 512
	MaxIconDimension = 4096

	CropModeCenter = "crop"
	CropModeFit    = "fit"

	DefaultBgColor = "#FFFFFF"
)

// DensitySpec describes one Android mipmap density bucket and its pixel sizes.
type DensitySpec struct {
	Folder         string
	LegacySize     int // 48dp scaled: 48, 72, 96, 144, 192
	ForegroundSize int // 108dp scaled: 108, 162, 216, 324, 432
	SafeZoneSize   int // 66dp scaled: 66, 99, 132, 198, 264
}

// AndroidDensities defines the five standard Android launcher icon density buckets.
var AndroidDensities = []DensitySpec{
	{Folder: "mipmap-mdpi", LegacySize: 48, ForegroundSize: 108, SafeZoneSize: 66},
	{Folder: "mipmap-hdpi", LegacySize: 72, ForegroundSize: 162, SafeZoneSize: 99},
	{Folder: "mipmap-xhdpi", LegacySize: 96, ForegroundSize: 216, SafeZoneSize: 132},
	{Folder: "mipmap-xxhdpi", LegacySize: 144, ForegroundSize: 324, SafeZoneSize: 198},
	{Folder: "mipmap-xxxhdpi", LegacySize: 192, ForegroundSize: 432, SafeZoneSize: 264},
}

// UploadedIcon holds metadata for a validated, staged custom app icon.
type UploadedIcon struct {
	ID          string `json:"id"`
	Filename    string `json:"filename"`
	ContentType string `json:"content_type"`
	Width       int    `json:"width"`
	Height      int    `json:"height"`
	Size        int64  `json:"size"`
	Path        string `json:"-"`
}

// GenerateOptions controls how the source image is prepared for Android launcher icons.
type GenerateOptions struct {
	CropMode   string // "crop" (default) or "fit"
	FitBgColor string // Hex color used when CropMode == "fit" for non-square images
	BgColor    string // Hex color for adaptive icon background layer (default "#FFFFFF")
	IconName   string // Base resource name, default "ic_launcher"
	RoundName  string // Round resource name, default "ic_launcher_round" (may equal IconName)
}

// GeneratedAsset represents one generated PNG or XML asset ready to write into res/.
type GeneratedAsset struct {
	RelPath string // e.g., "mipmap-xxxhdpi/ic_launcher.png"
	Data    []byte
	Kind    string // "legacy", "round", "foreground", "adaptive-xml"
}

// DecodedIcon holds the safely decoded source image and its validated metadata.
type DecodedIcon struct {
	Image       image.Image
	ContentType string
	Format      string
	Width       int
	Height      int
	Size        int64
}

var (
	hex6Regex  = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)
	hex3Regex  = regexp.MustCompile(`^#[0-9A-Fa-f]{3}$`)
	iconIDRule = regexp.MustCompile(`^[a-f0-9]{16}$`)
)

// NormalizeHexColor validates and normalizes a CSS hex color (#RGB or #RRGGBB) to uppercase #RRGGBB.
func NormalizeHexColor(input string, fallback string) (string, error) {
	s := strings.TrimSpace(input)
	if s == "" {
		if fallback != "" {
			return strings.ToUpper(fallback), nil
		}
		return DefaultBgColor, nil
	}
	if !strings.HasPrefix(s, "#") {
		s = "#" + s
	}
	if hex3Regex.MatchString(s) {
		r, g, b := s[1:2], s[2:3], s[3:4]
		return strings.ToUpper("#" + r + r + g + g + b + b), nil
	}
	if hex6Regex.MatchString(s) {
		return strings.ToUpper(s), nil
	}
	return "", fmt.Errorf("invalid hex color %q (expected #RRGGBB)", input)
}

// ParseHexColor converts a normalized #RRGGBB string into color.NRGBA.
func ParseHexColor(hexColor string) (color.NRGBA, error) {
	norm, err := NormalizeHexColor(hexColor, DefaultBgColor)
	if err != nil {
		return color.NRGBA{}, err
	}
	b, err := hex.DecodeString(norm[1:])
	if err != nil || len(b) != 3 {
		return color.NRGBA{}, fmt.Errorf("invalid hex color %q", hexColor)
	}
	return color.NRGBA{R: b[0], G: b[1], B: b[2], A: 255}, nil
}

// SniffImageContentType inspects leading magic bytes and strictly allows PNG, JPEG, or WebP.
func SniffImageContentType(data []byte) (string, error) {
	if len(data) < 12 {
		return "", errors.New("file is too small to be a valid image")
	}

	sniffLen := len(data)
	if sniffLen > 512 {
		sniffLen = 512
	}
	ct := http.DetectContentType(data[:sniffLen])

	// Confirm explicit magic bytes in addition to http.DetectContentType
	switch {
	case ct == "image/png" && bytes.HasPrefix(data, []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}):
		return "image/png", nil
	case ct == "image/jpeg" && len(data) >= 3 && data[0] == 0xff && data[1] == 0xd8 && data[2] == 0xff:
		return "image/jpeg", nil
	case ct == "image/webp" && bytes.Equal(data[0:4], []byte("RIFF")) && bytes.Equal(data[8:12], []byte("WEBP")):
		return "image/webp", nil
	default:
		return "", fmt.Errorf("unsupported image format (%s): only PNG, JPEG, and WebP are accepted", ct)
	}
}

// ValidateAndDecode enforces size limits, real content-type sniffing, dimension bounds
// (preventing decompression bombs), and safe decoding.
func ValidateAndDecode(data []byte) (*DecodedIcon, error) {
	if len(data) == 0 {
		return nil, errors.New("uploaded image is empty")
	}
	if len(data) > MaxIconBytes {
		return nil, fmt.Errorf("image exceeds maximum allowed size of 5 MB")
	}

	ct, err := SniffImageContentType(data)
	if err != nil {
		return nil, err
	}

	// Decode header config FIRST to reject decompression bombs before allocating full pixel buffers.
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("failed to inspect image header: %w", err)
	}

	if format != "png" && format != "jpeg" && format != "webp" {
		return nil, fmt.Errorf("unsupported decoded image format %q: only PNG, JPEG, and WebP are accepted", format)
	}

	if cfg.Width <= 0 || cfg.Height <= 0 {
		return nil, errors.New("image has invalid zero dimensions")
	}
	if cfg.Width > MaxIconDimension || cfg.Height > MaxIconDimension ||
		int64(cfg.Width)*int64(cfg.Height) > int64(MaxIconDimension)*int64(MaxIconDimension) {
		return nil, fmt.Errorf("image dimensions %dx%d exceed maximum allowed %dx%d",
			cfg.Width, cfg.Height, MaxIconDimension, MaxIconDimension)
	}
	if cfg.Width < MinIconDimension || cfg.Height < MinIconDimension {
		return nil, fmt.Errorf("image dimensions %dx%d are too small (minimum %dx%d, recommended 1024x1024)",
			cfg.Width, cfg.Height, MinIconDimension, MinIconDimension)
	}

	img, decodedFmt, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("failed to decode image: %w", err)
	}
	if decodedFmt != "png" && decodedFmt != "jpeg" && decodedFmt != "webp" {
		return nil, fmt.Errorf("unsupported decoded image format %q", decodedFmt)
	}

	bounds := img.Bounds()
	w, h := bounds.Dx(), bounds.Dy()
	if w < MinIconDimension || h < MinIconDimension {
		return nil, fmt.Errorf("decoded image %dx%d is smaller than minimum %dx%d", w, h, MinIconDimension, MinIconDimension)
	}
	if w > MaxIconDimension || h > MaxIconDimension {
		return nil, fmt.Errorf("decoded image %dx%d exceeds maximum %dx%d", w, h, MaxIconDimension, MaxIconDimension)
	}

	return &DecodedIcon{
		Image:       img,
		ContentType: ct,
		Format:      decodedFmt,
		Width:       w,
		Height:      h,
		Size:        int64(len(data)),
	}, nil
}

// ValidateAndDecodeFile reads and validates an image file from disk safely with a 5 MB read cap.
func ValidateAndDecodeFile(path string) (*DecodedIcon, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("failed to open icon file: %w", err)
	}
	defer f.Close()

	data, err := io.ReadAll(io.LimitReader(f, MaxIconBytes+1))
	if err != nil {
		return nil, fmt.Errorf("failed to read icon file: %w", err)
	}
	return ValidateAndDecode(data)
}

// PrepareSquareBase converts the source image into a square NRGBA image while preserving transparency.
// - If already square, it is returned as NRGBA with transparency intact.
// - If non-square and cropMode == "fit", it is scaled to fit inside a square canvas filled with fitBg.
// - Otherwise (cropMode == "crop"), it is center-cropped to a square preserving transparency.
func PrepareSquareBase(src image.Image, cropMode string, fitBg color.NRGBA) *image.NRGBA {
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	if w == h {
		return imaging.Clone(src)
	}

	mode := strings.ToLower(strings.TrimSpace(cropMode))
	if mode == CropModeFit {
		side := w
		if h > side {
			side = h
		}
		if side > 1024 {
			side = 1024
		}
		fitted := imaging.Fit(src, side, side, imaging.Lanczos)
		canvas := imaging.New(side, side, fitBg)
		return imaging.OverlayCenter(canvas, fitted, 1.0)
	}

	// Default: crop to center
	side := w
	if h < side {
		side = h
	}
	return imaging.CropCenter(src, side, side)
}

// ApplyCircularMask masks an NRGBA image into a smooth anti-aliased circle while preserving inner alpha.
func ApplyCircularMask(src *image.NRGBA) *image.NRGBA {
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	dst := imaging.Clone(src)

	cx := float64(w) / 2.0
	cy := float64(h) / 2.0
	radius := math.Min(cx, cy)

	for y := 0; y < h; y++ {
		dy := (float64(y) + 0.5) - cy
		for x := 0; x < w; x++ {
			dx := (float64(x) + 0.5) - cx
			dist := math.Hypot(dx, dy)
			idx := y*dst.Stride + x*4

			if dist >= radius+0.5 {
				dst.Pix[idx+3] = 0
			} else if dist > radius-0.5 {
				// Smooth 1px anti-aliased edge
				coverage := (radius + 0.5) - dist
				if coverage < 0 {
					coverage = 0
				} else if coverage > 1 {
					coverage = 1
				}
				origAlpha := float64(dst.Pix[idx+3])
				dst.Pix[idx+3] = uint8(math.Round(origAlpha * coverage))
			}
		}
	}
	return dst
}

// BuildAdaptiveForeground places the resized logo centered inside the 66dp safe zone
// of a transparent 108dp canvas.
func BuildAdaptiveForeground(squareBase *image.NRGBA, canvasSize int, safeZoneSize int) *image.NRGBA {
	resized := imaging.Resize(squareBase, safeZoneSize, safeZoneSize, imaging.Lanczos)
	canvas := image.NewNRGBA(image.Rect(0, 0, canvasSize, canvasSize))
	return imaging.OverlayCenter(canvas, resized, 1.0)
}

func encodePNG(img image.Image) ([]byte, error) {
	var buf bytes.Buffer
	enc := png.Encoder{CompressionLevel: png.BestCompression}
	if err := enc.Encode(&buf, img); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// GenerateAllAssets produces all legacy, round, adaptive foreground PNGs, and adaptive XML files in memory.
func GenerateAllAssets(src image.Image, opts GenerateOptions) ([]GeneratedAsset, string, error) {
	iconName := strings.TrimSpace(opts.IconName)
	if iconName == "" {
		iconName = "ic_launcher"
	}
	roundName := strings.TrimSpace(opts.RoundName)
	if roundName == "" {
		roundName = iconName + "_round"
	}

	bgHex, err := NormalizeHexColor(opts.BgColor, DefaultBgColor)
	if err != nil {
		return nil, "", fmt.Errorf("invalid adaptive background color: %w", err)
	}

	fitBgHex, err := NormalizeHexColor(opts.FitBgColor, bgHex)
	if err != nil {
		return nil, "", fmt.Errorf("invalid fit background color: %w", err)
	}
	fitBgColor, err := ParseHexColor(fitBgHex)
	if err != nil {
		return nil, "", err
	}

	squareBase := PrepareSquareBase(src, opts.CropMode, fitBgColor)
	fgName := iconName + "_foreground"
	bgResName := iconName + "_background"

	var assets []GeneratedAsset

	for _, d := range AndroidDensities {
		// 1. Legacy launcher icon (ic_launcher.png)
		legacyImg := imaging.Resize(squareBase, d.LegacySize, d.LegacySize, imaging.Lanczos)
		legacyBytes, err := encodePNG(legacyImg)
		if err != nil {
			return nil, "", fmt.Errorf("failed to encode %s/%s.png: %w", d.Folder, iconName, err)
		}
		assets = append(assets, GeneratedAsset{
			RelPath: filepath.Join(d.Folder, iconName+".png"),
			Data:    legacyBytes,
			Kind:    "legacy",
		})

		// 2. Round legacy launcher icon (ic_launcher_round.png) if distinct from iconName
		if roundName != iconName {
			roundImg := ApplyCircularMask(legacyImg)
			roundBytes, err := encodePNG(roundImg)
			if err != nil {
				return nil, "", fmt.Errorf("failed to encode %s/%s.png: %w", d.Folder, roundName, err)
			}
			assets = append(assets, GeneratedAsset{
				RelPath: filepath.Join(d.Folder, roundName+".png"),
				Data:    roundBytes,
				Kind:    "round",
			})
		}

		// 3. Adaptive foreground (ic_launcher_foreground.png) in 108dp canvas with 66dp safe zone
		fgImg := BuildAdaptiveForeground(squareBase, d.ForegroundSize, d.SafeZoneSize)
		fgBytes, err := encodePNG(fgImg)
		if err != nil {
			return nil, "", fmt.Errorf("failed to encode %s/%s.png: %w", d.Folder, fgName, err)
		}
		assets = append(assets, GeneratedAsset{
			RelPath: filepath.Join(d.Folder, fgName+".png"),
			Data:    fgBytes,
			Kind:    "foreground",
		})
	}

	// 4. Adaptive icon XMLs in mipmap-anydpi-v26
	adaptiveXML := fmt.Sprintf(`<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/%s"/>
    <foreground android:drawable="@mipmap/%s"/>
</adaptive-icon>
`, bgResName, fgName)

	assets = append(assets, GeneratedAsset{
		RelPath: filepath.Join("mipmap-anydpi-v26", iconName+".xml"),
		Data:    []byte(adaptiveXML),
		Kind:    "adaptive-xml",
	})

	if roundName != iconName {
		assets = append(assets, GeneratedAsset{
			RelPath: filepath.Join("mipmap-anydpi-v26", roundName+".xml"),
			Data:    []byte(adaptiveXML),
			Kind:    "adaptive-xml",
		})
	}

	return assets, bgHex, nil
}

// Store manages staged uploaded icons on disk before a build consumes them.
type Store struct {
	baseDir string
}

// NewStore creates the icon staging directory with restricted 0700 permissions.
func NewStore(dataDir string) (*Store, error) {
	dir := filepath.Join(dataDir, "icons")
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, fmt.Errorf("failed to create icons directory: %w", err)
	}
	return &Store{baseDir: dir}, nil
}

func randomHexID() (string, error) {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func extForContentType(ct string) string {
	switch ct {
	case "image/png":
		return ".png"
	case "image/jpeg":
		return ".jpg"
	case "image/webp":
		return ".webp"
	default:
		return ".img"
	}
}

// SaveUpload reads, strictly validates, and stores an uploaded icon in staging.
func (s *Store) SaveUpload(r io.Reader, origFilename string) (*UploadedIcon, error) {
	data, err := io.ReadAll(io.LimitReader(r, MaxIconBytes+1))
	if err != nil {
		return nil, fmt.Errorf("failed to read uploaded image: %w", err)
	}

	decoded, err := ValidateAndDecode(data)
	if err != nil {
		return nil, err
	}

	id, err := randomHexID()
	if err != nil {
		return nil, fmt.Errorf("failed to generate icon ID: %w", err)
	}

	iconDir := filepath.Join(s.baseDir, id)
	if err := os.MkdirAll(iconDir, 0700); err != nil {
		return nil, fmt.Errorf("failed to create icon staging dir: %w", err)
	}

	ext := extForContentType(decoded.ContentType)
	targetPath := filepath.Join(iconDir, "source"+ext)
	if err := os.WriteFile(targetPath, data, 0600); err != nil {
		_ = os.RemoveAll(iconDir)
		return nil, fmt.Errorf("failed to save uploaded icon: %w", err)
	}

	safeName := filepath.Base(strings.TrimSpace(origFilename))
	if safeName == "" || safeName == "." || safeName == "/" {
		safeName = "app-icon" + ext
	}

	return &UploadedIcon{
		ID:          id,
		Filename:    safeName,
		ContentType: decoded.ContentType,
		Width:       decoded.Width,
		Height:      decoded.Height,
		Size:        decoded.Size,
		Path:        targetPath,
	}, nil
}

// GetPath returns the file path of a staged icon by ID.
func (s *Store) GetPath(id string) (string, error) {
	id = strings.TrimSpace(id)
	if !iconIDRule.MatchString(id) {
		return "", errors.New("invalid icon ID")
	}
	dir := filepath.Join(s.baseDir, id)
	entries, err := os.ReadDir(dir)
	if err != nil {
		return "", errors.New("uploaded icon not found")
	}
	for _, e := range entries {
		if !e.IsDir() && strings.HasPrefix(e.Name(), "source.") {
			return filepath.Join(dir, e.Name()), nil
		}
	}
	return "", errors.New("uploaded icon file missing")
}

// ConsumeTo moves/copies the staged icon into destDir and removes its staging directory.
func (s *Store) ConsumeTo(id string, destDir string) (string, error) {
	srcPath, err := s.GetPath(id)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(destDir, 0700); err != nil {
		return "", fmt.Errorf("failed to create build icon directory: %w", err)
	}
	dstPath := filepath.Join(destDir, filepath.Base(srcPath))
	data, err := os.ReadFile(srcPath)
	if err != nil {
		return "", fmt.Errorf("failed to read staged icon: %w", err)
	}
	if err := os.WriteFile(dstPath, data, 0600); err != nil {
		return "", fmt.Errorf("failed to stage icon into build directory: %w", err)
	}
	_ = s.Delete(id)
	return dstPath, nil
}

// Delete removes one staged icon by ID.
func (s *Store) Delete(id string) error {
	id = strings.TrimSpace(id)
	if !iconIDRule.MatchString(id) {
		return errors.New("invalid icon ID")
	}
	return os.RemoveAll(filepath.Join(s.baseDir, id))
}

// CleanupAll removes all staged icons from disk.
func (s *Store) CleanupAll() error {
	entries, err := os.ReadDir(s.baseDir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	for _, e := range entries {
		_ = os.RemoveAll(filepath.Join(s.baseDir, e.Name()))
	}
	return nil
}
