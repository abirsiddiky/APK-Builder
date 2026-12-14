package icon

import (
	"image/color"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseManifestIcons_DefaultAndCustomNames(t *testing.T) {
	tmp := t.TempDir()
	manifestPath := filepath.Join(tmp, "app", "src", "main", "AndroidManifest.xml")
	if err := os.MkdirAll(filepath.Dir(manifestPath), 0755); err != nil {
		t.Fatal(err)
	}

	xml := `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:label="Demo"
        android:icon="@mipmap/custom_app_icon"
        android:roundIcon="@mipmap/custom_app_icon_round">
    </application>
</manifest>`
	if err := os.WriteFile(manifestPath, []byte(xml), 0644); err != nil {
		t.Fatal(err)
	}

	info, err := ParseManifestIcons(manifestPath)
	if err != nil {
		t.Fatalf("ParseManifestIcons failed: %v", err)
	}
	if info.IconType != "mipmap" || info.IconName != "custom_app_icon" {
		t.Fatalf("unexpected icon info: %+v", info)
	}
	if info.RoundIconType != "mipmap" || info.RoundIconName != "custom_app_icon_round" {
		t.Fatalf("unexpected roundIcon info: %+v", info)
	}
}

func TestInjectIntoProject_GradleConflictsAndColorUpdate(t *testing.T) {
	tmp := t.TempDir()
	resDir := filepath.Join(tmp, "app", "src", "main", "res")
	manifestPath := filepath.Join(tmp, "app", "src", "main", "AndroidManifest.xml")

	// Create existing conflicting .webp icons, old anydpi-v26 XML, and values/colors.xml
	for _, d := range []string{"mipmap-mdpi", "mipmap-hdpi", "mipmap-anydpi-v26", "mipmap-anydpi", "values"} {
		if err := os.MkdirAll(filepath.Join(resDir, d), 0755); err != nil {
			t.Fatal(err)
		}
	}
	_ = os.WriteFile(filepath.Join(resDir, "mipmap-mdpi", "ic_launcher.webp"), []byte("old-webp"), 0644)
	_ = os.WriteFile(filepath.Join(resDir, "mipmap-hdpi", "ic_launcher_round.webp"), []byte("old-round-webp"), 0644)
	_ = os.WriteFile(filepath.Join(resDir, "mipmap-anydpi-v26", "ic_launcher.xml"), []byte("<old/>"), 0644)
	_ = os.WriteFile(filepath.Join(resDir, "mipmap-anydpi", "ic_launcher.xml"), []byte("<old-anydpi/>"), 0644)
	_ = os.WriteFile(filepath.Join(resDir, "values", "colors.xml"), []byte(`<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#111111</color>
</resources>`), 0644)

	// Manifest with NO android:icon attribute (should be added automatically!)
	manifestXML := `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="NoIconApp">
        <activity android:name=".MainActivity"/>
    </application>
</manifest>`
	if err := os.WriteFile(manifestPath, []byte(manifestXML), 0644); err != nil {
		t.Fatal(err)
	}

	srcPath := filepath.Join(tmp, "uploaded.png")
	if err := os.WriteFile(srcPath, makeTestPNG(t, 512, 512, color.NRGBA{R: 56, G: 189, B: 248, A: 255}), 0600); err != nil {
		t.Fatal(err)
	}

	var logs []string
	res, err := InjectIntoProject(tmp, false, InjectConfig{
		SourceImagePath: srcPath,
		WorkDir:         filepath.Join(tmp, "stage"),
		CropMode:        CropModeCenter,
		BgColor:         "#0f172a",
	}, func(line string) {
		logs = append(logs, line)
	})
	if err != nil {
		t.Fatalf("InjectIntoProject failed: %v", err)
	}
	if !res.ManifestEdited {
		t.Fatal("expected manifest to be edited when android:icon was missing")
	}
	if res.RemovedFiles < 4 {
		t.Fatalf("expected at least 4 conflicting files removed, got %d", res.RemovedFiles)
	}
	if res.GeneratedFiles != 18 {
		t.Fatalf("expected 18 generated files, got %d", res.GeneratedFiles)
	}

	// Conflicting .webp and mipmap-anydpi/ic_launcher.xml must be gone
	if _, err := os.Stat(filepath.Join(resDir, "mipmap-mdpi", "ic_launcher.webp")); !os.IsNotExist(err) {
		t.Fatal("expected old ic_launcher.webp to be removed")
	}
	if _, err := os.Stat(filepath.Join(resDir, "mipmap-anydpi", "ic_launcher.xml")); !os.IsNotExist(err) {
		t.Fatal("expected old mipmap-anydpi/ic_launcher.xml to be removed")
	}

	// New PNGs and XML must exist
	for _, rel := range []string{
		"mipmap-mdpi/ic_launcher.png",
		"mipmap-xxxhdpi/ic_launcher.png",
		"mipmap-xxxhdpi/ic_launcher_round.png",
		"mipmap-xxxhdpi/ic_launcher_foreground.png",
		"mipmap-anydpi-v26/ic_launcher.xml",
		"mipmap-anydpi-v26/ic_launcher_round.xml",
	} {
		if _, err := os.Stat(filepath.Join(resDir, rel)); err != nil {
			t.Fatalf("expected generated file %s: %v", rel, err)
		}
	}

	// Existing colors.xml should be updated in-place without creating duplicate ic_launcher_background.xml
	colorsData, err := os.ReadFile(filepath.Join(resDir, "values", "colors.xml"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(colorsData), `<color name="ic_launcher_background">#0F172A</color>`) {
		t.Fatalf("expected updated color in colors.xml, got:\n%s", string(colorsData))
	}
	if _, err := os.Stat(filepath.Join(resDir, "values", "ic_launcher_background.xml")); !os.IsNotExist(err) {
		t.Fatal("should not create duplicate values/ic_launcher_background.xml when already defined in colors.xml")
	}

	// Manifest should now include android:icon and android:roundIcon
	updatedManifest, err := os.ReadFile(manifestPath)
	if err != nil {
		t.Fatal(err)
	}
	ms := string(updatedManifest)
	if !strings.Contains(ms, `android:icon="@mipmap/ic_launcher"`) || !strings.Contains(ms, `android:roundIcon="@mipmap/ic_launcher_round"`) {
		t.Fatalf("expected manifest to have icon and roundIcon attributes, got:\n%s", ms)
	}
	if len(logs) == 0 {
		t.Fatal("expected log messages during icon injection")
	}
}

func TestInjectIntoProject_FlutterAndDrawableVectorIcon(t *testing.T) {
	tmp := t.TempDir()
	resDir := filepath.Join(tmp, "android", "app", "src", "main", "res")
	manifestPath := filepath.Join(tmp, "android", "app", "src", "main", "AndroidManifest.xml")

	if err := os.MkdirAll(filepath.Join(resDir, "drawable"), 0755); err != nil {
		t.Fatal(err)
	}
	// Old icon was a drawable XML vector named app_badge
	_ = os.WriteFile(filepath.Join(resDir, "drawable", "app_badge.xml"), []byte(`<vector/>`), 0644)

	manifestXML := `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:label="FlutterApp"
        android:icon="@drawable/app_badge">
    </application>
</manifest>`
	if err := os.WriteFile(manifestPath, []byte(manifestXML), 0644); err != nil {
		t.Fatal(err)
	}

	srcPath := filepath.Join(tmp, "uploaded.png")
	if err := os.WriteFile(srcPath, makeTestPNG(t, 600, 600, color.NRGBA{R: 16, G: 185, B: 129, A: 255}), 0600); err != nil {
		t.Fatal(err)
	}

	res, err := InjectIntoProject(tmp, true, InjectConfig{
		SourceImagePath: srcPath,
		CropMode:        CropModeCenter,
		BgColor:         "#FFFFFF",
	}, nil)
	if err != nil {
		t.Fatalf("Flutter InjectIntoProject failed: %v", err)
	}
	if res.IconName != "app_badge" || res.RoundIconName != "app_badge_round" {
		t.Fatalf("unexpected custom icon names: %+v", res)
	}
	if _, err := os.Stat(filepath.Join(resDir, "drawable", "app_badge.xml")); !os.IsNotExist(err) {
		t.Fatal("expected old drawable vector app_badge.xml to be removed")
	}
	if _, err := os.Stat(filepath.Join(resDir, "mipmap-xxxhdpi", "app_badge.png")); err != nil {
		t.Fatalf("expected mipmap-xxxhdpi/app_badge.png: %v", err)
	}
	if _, err := os.Stat(filepath.Join(resDir, "values", "app_badge_background.xml")); err != nil {
		t.Fatalf("expected values/app_badge_background.xml: %v", err)
	}

	updatedManifest, err := os.ReadFile(manifestPath)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(updatedManifest), `android:icon="@mipmap/app_badge"`) {
		t.Fatalf("expected manifest updated to @mipmap/app_badge, got:\n%s", string(updatedManifest))
	}
}
