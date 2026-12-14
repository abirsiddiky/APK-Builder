package icon

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// ManifestIconInfo holds parsed icon references from AndroidManifest.xml.
type ManifestIconInfo struct {
	ManifestPath   string
	ResDir         string
	IconType       string // "mipmap" or "drawable" (or "" if missing)
	IconName       string // e.g. "ic_launcher"
	HasIconAttr    bool
	RoundIconType  string // "mipmap" or "drawable" (or "" if missing)
	RoundIconName  string // e.g. "ic_launcher_round"
	HasRoundAttr   bool
}

// InjectConfig defines the parameters for injecting a custom icon into a cloned project.
type InjectConfig struct {
	SourceImagePath string
	WorkDir         string // Temp staging dir inside buildDir for generated assets before copying to repo
	CropMode        string
	FitBgColor      string
	BgColor         string
}

// InjectResult summarizes what was injected for build logging and verification.
type InjectResult struct {
	ManifestPath   string
	ResDir         string
	IconName       string
	RoundIconName  string
	GeneratedFiles int
	RemovedFiles   int
	ManifestEdited bool
}

var (
	appOpenTagRe    = regexp.MustCompile(`(?s)<application\b[^>]*>`)
	iconAttrRe      = regexp.MustCompile(`android:icon\s*=\s*"([^"]*)"`)
	roundIconAttrRe = regexp.MustCompile(`android:roundIcon\s*=\s*"([^"]*)"`)
	validResNameRe  = regexp.MustCompile(`^[a-zA-Z_][a-zA-Z0-9_]*$`)
)

// FindAppManifest locates the Android app module's AndroidManifest.xml for Gradle or Flutter projects.
func FindAppManifest(projectDir string, isFlutter bool) (string, error) {
	if isFlutter {
		cand := filepath.Join(projectDir, "android", "app", "src", "main", "AndroidManifest.xml")
		if fi, err := os.Stat(cand); err == nil && !fi.IsDir() {
			return cand, nil
		}
		return "", fmt.Errorf("Flutter AndroidManifest.xml not found at android/app/src/main/AndroidManifest.xml")
	}

	// Standard Gradle app module locations in priority order
	directCandidates := []string{
		filepath.Join(projectDir, "app", "src", "main", "AndroidManifest.xml"),
		filepath.Join(projectDir, "src", "main", "AndroidManifest.xml"),
		filepath.Join(projectDir, "android", "app", "src", "main", "AndroidManifest.xml"),
	}
	for _, cand := range directCandidates {
		if fi, err := os.Stat(cand); err == nil && !fi.IsDir() {
			return cand, nil
		}
	}

	// Fallback: search submodules for a main manifest declaring a launcher activity or application tag
	var launcherMatch string
	var anyAppMatch string

	_ = filepath.WalkDir(projectDir, func(p string, d os.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			name := d.Name()
			if name == ".git" || name == ".gradle" || name == "build" || name == "node_modules" ||
				name == "test" || name == "androidTest" {
				return filepath.SkipDir
			}
			return nil
		}
		if d.Name() != "AndroidManifest.xml" {
			return nil
		}
		slash := filepath.ToSlash(p)
		if !strings.Contains(slash, "/src/main/AndroidManifest.xml") {
			return nil
		}
		data, rerr := os.ReadFile(p)
		if rerr != nil {
			return nil
		}
		content := string(data)
		if strings.Contains(content, "android.intent.category.LAUNCHER") {
			launcherMatch = p
			return filepath.SkipAll
		}
		if anyAppMatch == "" && strings.Contains(content, "<application") {
			anyAppMatch = p
		}
		return nil
	})

	if launcherMatch != "" {
		return launcherMatch, nil
	}
	if anyAppMatch != "" {
		return anyAppMatch, nil
	}
	return "", errors.New("could not locate AndroidManifest.xml in the cloned project")
}

// ParseResourceRef splits an Android resource reference like "@mipmap/ic_launcher" into ("mipmap", "ic_launcher").
func ParseResourceRef(ref string) (resType string, resName string, err error) {
	ref = strings.TrimSpace(ref)
	if !strings.HasPrefix(ref, "@") {
		return "", "", fmt.Errorf("unsupported icon reference %q (expected @mipmap/<name> or @drawable/<name>)", ref)
	}
	trimmed := strings.TrimPrefix(ref, "@")
	parts := strings.SplitN(trimmed, "/", 2)
	if len(parts) != 2 {
		return "", "", fmt.Errorf("malformed icon resource reference %q", ref)
	}
	resType = strings.TrimSpace(parts[0])
	resName = strings.TrimSpace(parts[1])
	if resType != "mipmap" && resType != "drawable" {
		return "", "", fmt.Errorf("unsupported icon resource type %q in %q", resType, ref)
	}
	if !validResNameRe.MatchString(resName) {
		return "", "", fmt.Errorf("invalid Android resource name %q in %q", resName, ref)
	}
	return resType, resName, nil
}

// ParseManifestIcons inspects AndroidManifest.xml and returns the icon & roundIcon resource details.
func ParseManifestIcons(manifestPath string) (*ManifestIconInfo, error) {
	data, err := os.ReadFile(manifestPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read AndroidManifest.xml: %w", err)
	}
	content := string(data)

	appTag := appOpenTagRe.FindString(content)
	if appTag == "" {
		return nil, errors.New("AndroidManifest.xml does not contain an <application> tag")
	}

	info := &ManifestIconInfo{
		ManifestPath: manifestPath,
		ResDir:       filepath.Join(filepath.Dir(manifestPath), "res"),
		IconName:     "ic_launcher",
		RoundIconName: "ic_launcher_round",
	}

	if m := iconAttrRe.FindStringSubmatch(appTag); len(m) == 2 {
		info.HasIconAttr = true
		resType, resName, err := ParseResourceRef(m[1])
		if err != nil {
			return nil, fmt.Errorf("invalid android:icon attribute: %w", err)
		}
		info.IconType = resType
		info.IconName = resName
		info.RoundIconName = resName + "_round"
	}

	if m := roundIconAttrRe.FindStringSubmatch(appTag); len(m) == 2 {
		info.HasRoundAttr = true
		resType, resName, err := ParseResourceRef(m[1])
		if err != nil {
			return nil, fmt.Errorf("invalid android:roundIcon attribute: %w", err)
		}
		info.RoundIconType = resType
		info.RoundIconName = resName
	}

	return info, nil
}

// EnsureManifestMipmapIcons ensures <application> in AndroidManifest.xml points
// android:icon to @mipmap/<iconName> and android:roundIcon to @mipmap/<roundName>.
// Returns whether the manifest file was modified.
func EnsureManifestMipmapIcons(manifestPath string, iconName string, roundName string) (bool, error) {
	data, err := os.ReadFile(manifestPath)
	if err != nil {
		return false, fmt.Errorf("failed to read AndroidManifest.xml: %w", err)
	}
	original := string(data)
	loc := appOpenTagRe.FindStringIndex(original)
	if loc == nil {
		return false, errors.New("AndroidManifest.xml does not contain an <application> tag")
	}

	appTag := original[loc[0]:loc[1]]
	updatedTag := appTag
	targetIcon := fmt.Sprintf(`android:icon="@mipmap/%s"`, iconName)
	targetRound := fmt.Sprintf(`android:roundIcon="@mipmap/%s"`, roundName)

	if iconAttrRe.MatchString(updatedTag) {
		updatedTag = iconAttrRe.ReplaceAllString(updatedTag, targetIcon)
	} else {
		updatedTag = insertAttrIntoTag(updatedTag, targetIcon)
	}

	if roundIconAttrRe.MatchString(updatedTag) {
		updatedTag = roundIconAttrRe.ReplaceAllString(updatedTag, targetRound)
	} else {
		updatedTag = insertAttrIntoTag(updatedTag, targetRound)
	}

	if updatedTag == appTag {
		return false, nil
	}

	updatedContent := original[:loc[0]] + updatedTag + original[loc[1]:]
	if err := os.WriteFile(manifestPath, []byte(updatedContent), 0644); err != nil {
		return false, fmt.Errorf("failed to update AndroidManifest.xml: %w", err)
	}
	return true, nil
}

func insertAttrIntoTag(openTag string, attr string) string {
	// Handle self-closing <application .../> or regular <application ...>
	if strings.HasSuffix(openTag, "/>") {
		return strings.TrimSuffix(openTag, "/>") + "\n        " + attr + " />"
	}
	return strings.TrimSuffix(openTag, ">") + "\n        " + attr + ">"
}

// removeConflictingResources removes any existing files matching target resource names
// in every mipmap* folder (and conflicting adaptive/vector drawable files when needed)
// so AAPT2 does not fail with duplicate resource errors (e.g., old .webp vs new .png).
func removeConflictingResources(resDir string, info *ManifestIconInfo, iconName, roundName, fgName string) (int, error) {
	entries, err := os.ReadDir(resDir)
	if err != nil {
		if os.IsNotExist(err) {
			return 0, nil
		}
		return 0, err
	}

	mipmapTargets := map[string]bool{
		iconName:  true,
		roundName: true,
		fgName:    true,
	}

	// If the project previously pointed android:icon or android:roundIcon to @drawable/<name>,
	// remove conflicting drawable-anydpi* XMLs or vector/raster files of that icon name if they
	// would collide with adaptive icons, while keeping non-launcher drawables safe.
	drawableTargets := map[string]bool{}
	if info.IconType == "drawable" {
		drawableTargets[info.IconName] = true
	}
	if info.RoundIconType == "drawable" {
		drawableTargets[info.RoundIconName] = true
	}

	removed := 0
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		dirName := entry.Name()
		isMipmap := dirName == "mipmap" || strings.HasPrefix(dirName, "mipmap-")
		isDrawable := dirName == "drawable" || strings.HasPrefix(dirName, "drawable-")
		if !isMipmap && !isDrawable {
			continue
		}

		subDir := filepath.Join(resDir, dirName)
		files, rerr := os.ReadDir(subDir)
		if rerr != nil {
			continue
		}
		for _, f := range files {
			if f.IsDir() {
				continue
			}
			base := strings.TrimSuffix(f.Name(), filepath.Ext(f.Name()))
			// Handle .9.png nine-patch naming too
			base = strings.TrimSuffix(base, ".9")

			shouldRemove := false
			if isMipmap && mipmapTargets[base] {
				shouldRemove = true
			} else if isDrawable && drawableTargets[base] {
				// Clean up old drawable XML/PNG/WebP icon files that were previously the app icon
				shouldRemove = true
			}

			if shouldRemove {
				if err := os.Remove(filepath.Join(subDir, f.Name())); err == nil {
					removed++
				}
			}
		}
	}
	return removed, nil
}

// upsertBackgroundColorResource updates <color name="<bgResName>"> in-place if already defined
// in res/values/*.xml (and values-night/*.xml), otherwise creates res/values/<bgResName>.xml.
func upsertBackgroundColorResource(resDir string, bgResName string, bgHex string) error {
	colorTagRe := regexp.MustCompile(
		fmt.Sprintf(`(<color\b[^>]*\bname\s*=\s*"%s"[^>]*>)([^<]*)(</color>)`, regexp.QuoteMeta(bgResName)),
	)

	updateDir := func(valuesDir string) (bool, error) {
		entries, err := os.ReadDir(valuesDir)
		if err != nil {
			if os.IsNotExist(err) {
				return false, nil
			}
			return false, err
		}
		found := false
		for _, e := range entries {
			if e.IsDir() || !strings.HasSuffix(strings.ToLower(e.Name()), ".xml") {
				continue
			}
			p := filepath.Join(valuesDir, e.Name())
			data, rerr := os.ReadFile(p)
			if rerr != nil {
				continue
			}
			content := string(data)
			if colorTagRe.MatchString(content) {
				updated := colorTagRe.ReplaceAllString(content, "${1}"+bgHex+"${3}")
				if werr := os.WriteFile(p, []byte(updated), 0644); werr != nil {
					return false, fmt.Errorf("failed to update %s: %w", p, werr)
				}
				found = true
			}
		}
		return found, nil
	}

	valuesDir := filepath.Join(resDir, "values")
	if err := os.MkdirAll(valuesDir, 0755); err != nil {
		return fmt.Errorf("failed to create values directory: %w", err)
	}

	updatedDefault, err := updateDir(valuesDir)
	if err != nil {
		return err
	}

	// Also update values-night if the project defines an override there
	_, err = updateDir(filepath.Join(resDir, "values-night"))
	if err != nil {
		return err
	}

	if !updatedDefault {
		colorXML := fmt.Sprintf(`<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="%s">%s</color>
</resources>
`, bgResName, bgHex)
		target := filepath.Join(valuesDir, bgResName+".xml")
		if err := os.WriteFile(target, []byte(colorXML), 0644); err != nil {
			return fmt.Errorf("failed to write %s: %w", target, err)
		}
	}

	return nil
}

// InjectIntoProject validates the icon, generates all Android launcher assets into a temp directory
// first (leaving the repo untouched on any failure), and then injects them into the cloned project.
func InjectIntoProject(projectDir string, isFlutter bool, cfg InjectConfig, logFn func(string)) (*InjectResult, error) {
	log := func(msg string) {
		if logFn != nil {
			logFn(msg)
		}
	}

	log("[Icon] Applying custom app icon...")

	// 1. Validate & decode source image BEFORE touching the repository
	decoded, err := ValidateAndDecodeFile(cfg.SourceImagePath)
	if err != nil {
		return nil, fmt.Errorf("source icon validation failed: %w", err)
	}
	log(fmt.Sprintf("[Icon] Decoded source image (%s, %dx%d px)", decoded.Format, decoded.Width, decoded.Height))

	// 2. Locate and parse AndroidManifest.xml BEFORE mutating any repo files
	manifestPath, err := FindAppManifest(projectDir, isFlutter)
	if err != nil {
		return nil, err
	}
	info, err := ParseManifestIcons(manifestPath)
	if err != nil {
		return nil, err
	}

	relManifest, _ := filepath.Rel(projectDir, manifestPath)
	if relManifest == "" {
		relManifest = manifestPath
	}
	log(fmt.Sprintf("[Icon] Found manifest %s (icon=%s, roundIcon=%s)",
		filepath.ToSlash(relManifest), info.IconName, info.RoundIconName))

	// 3. Generate all icon assets in memory (and stage to WorkDir if provided) BEFORE mutating repo
	genOpts := GenerateOptions{
		CropMode:   cfg.CropMode,
		FitBgColor: cfg.FitBgColor,
		BgColor:    cfg.BgColor,
		IconName:   info.IconName,
		RoundName:  info.RoundIconName,
	}
	assets, bgHex, err := GenerateAllAssets(decoded.Image, genOpts)
	if err != nil {
		return nil, fmt.Errorf("failed to generate launcher icon assets: %w", err)
	}

	if cfg.WorkDir != "" {
		for _, a := range assets {
			stagePath := filepath.Join(cfg.WorkDir, a.RelPath)
			if err := os.MkdirAll(filepath.Dir(stagePath), 0700); err != nil {
				return nil, fmt.Errorf("failed to create staging folder: %w", err)
			}
			if err := os.WriteFile(stagePath, a.Data, 0600); err != nil {
				return nil, fmt.Errorf("failed to stage generated asset %s: %w", a.RelPath, err)
			}
		}
	}

	// 4. Clean conflicting existing resources in res/mipmap* (and old @drawable icon if applicable)
	fgName := info.IconName + "_foreground"
	bgResName := info.IconName + "_background"
	if err := os.MkdirAll(info.ResDir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create res directory: %w", err)
	}

	removed, err := removeConflictingResources(info.ResDir, info, info.IconName, info.RoundIconName, fgName)
	if err != nil {
		return nil, fmt.Errorf("failed to remove conflicting icon resources: %w", err)
	}
	if removed > 0 {
		log(fmt.Sprintf("[Icon] Removed %d conflicting existing icon resource(s)", removed))
	}

	// 5. Write generated PNGs and adaptive-icon XMLs into res/
	for _, a := range assets {
		dst := filepath.Join(info.ResDir, a.RelPath)
		if err := os.MkdirAll(filepath.Dir(dst), 0755); err != nil {
			return nil, fmt.Errorf("failed to create resource directory for %s: %w", a.RelPath, err)
		}
		if err := os.WriteFile(dst, a.Data, 0644); err != nil {
			return nil, fmt.Errorf("failed to write %s: %w", a.RelPath, err)
		}
	}

	// 6. Write or update adaptive icon background color resource
	if err := upsertBackgroundColorResource(info.ResDir, bgResName, bgHex); err != nil {
		return nil, fmt.Errorf("failed to write adaptive background color: %w", err)
	}

	// 7. Ensure AndroidManifest.xml references @mipmap/<iconName> and @mipmap/<roundIconName>
	manifestEdited, err := EnsureManifestMipmapIcons(manifestPath, info.IconName, info.RoundIconName)
	if err != nil {
		return nil, err
	}
	if manifestEdited {
		log(fmt.Sprintf("[Icon] Updated %s to reference @mipmap/%s and @mipmap/%s",
			filepath.ToSlash(relManifest), info.IconName, info.RoundIconName))
	}

	totalGenerated := len(assets) + 1 // PNGs + adaptive XMLs + background color resource
	log(fmt.Sprintf("[Icon] Applying custom icon complete: generated %d files (background %s)", totalGenerated, bgHex))

	return &InjectResult{
		ManifestPath:   manifestPath,
		ResDir:         info.ResDir,
		IconName:       info.IconName,
		RoundIconName:  info.RoundIconName,
		GeneratedFiles: totalGenerated,
		RemovedFiles:   removed,
		ManifestEdited: manifestEdited,
	}, nil
}
