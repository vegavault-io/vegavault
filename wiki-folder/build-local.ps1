# Publish Wiki Script
# Builds vegavaultwiki.html with admin UI hidden and copies to git folder (no push)

$ErrorActionPreference = "Stop"

$WikiFolder = "C:\Users\rtnal\Nextcloud\teluric\vegavault\wiki-folder"
$GitFolder = "C:\Users\rtnal\Nextcloud\teluric\vegavault\git"
$TiddlersFolder = "$WikiFolder\tiddlers"
$NodeExe = "C:\Program Files\nodejs\node.exe"
$TiddlyWikiJs = "C:\Users\rtnal\AppData\Roaming\npm\node_modules\tiddlywiki\tiddlywiki.js"

# Tiddlers to modify for production (hide admin UI, disable sync)
$TiddlersToHide = @{
    '$__config_ShowEditToolbar.tid' = @{ text = "no" }
    '$__config_SyncDisabled.tid' = @{ text = "yes" }
    '$__core_ui_SideBar_Tools.tid' = @{ tags = "" }
    '$__core_ui_SideBar_More.tid' = @{ tags = "" }
    '$__admin_panel.tid' = @{ tags = "" }
    '$__core_ui_Buttons_save-wiki.tid' = @{ tags = "" }
    '$__core_ui_Buttons_new-tiddler.tid' = @{ tags = "" }
    '$__core_ui_Buttons_import.tid' = @{ tags = "" }
    '$__core_ui_Buttons_control-panel.tid' = @{ tags = "" }
    '$__core_ui_Buttons_delete.tid' = @{ tags = "" }
    '$__core_ui_Buttons_edit.tid' = @{ tags = "" }
    '$__core_ui_AdvancedSearch_Filter.tid' = @{ tags = "" }
    '$__core_ui_AdvancedSearch_Shadows.tid' = @{ tags = "" }
    '$__core_ui_AdvancedSearch_System.tid' = @{ tags = "" }
    '$__HistoryList.json' = @{ text = "[]" }
    '$__config_ViewToolbarButtons_Visibility_$__core_ui_Buttons_edit.tid' = @{ text = "hide" }
    '$__config_ViewToolbarButtons_Visibility_$__core_ui_Buttons_delete.tid' = @{ text = "hide" }
}

# Files that need custom production versions (backup and replace)
$CustomProductionFiles = @(
    '$__custom_topbar-sidebar-buttons.tid',
    '$__custom_topbar-responsive.tid',
    '$__custom_ViewTemplate_custom-title.tid'
)

# Production StoryList content (brackets needed for space in title)
$ProductionStoryList = @"
list: [[Catalogue]]
title: `$:/StoryList
type: text/vnd.tiddlywiki
"@

# Production HistoryList content (empty)
$ProductionHistoryList = "[]"

$BackupFolder = "$WikiFolder\.backup-build"

function Write-Status($message) {
    Write-Host "[PUBLISH] $message" -ForegroundColor Cyan
}

function Backup-Tiddlers {
    Write-Status "Backing up tiddlers and config..."
    if (Test-Path $BackupFolder) {
        Remove-Item $BackupFolder -Recurse -Force
    }
    New-Item -ItemType Directory -Path $BackupFolder | Out-Null

    $configPath = Join-Path $WikiFolder "tiddlywiki.info"
    $prodConfigPath = Join-Path $WikiFolder "tiddlywiki.info.production"
    if (Test-Path $configPath) {
        Copy-Item $configPath $BackupFolder
        if (Test-Path $prodConfigPath) {
            Copy-Item $prodConfigPath $configPath -Force
            Write-Host "  Swapped to production config"
        }
    }

    foreach ($filename in $TiddlersToHide.Keys) {
        $sourcePath = Join-Path $TiddlersFolder $filename
        if (Test-Path $sourcePath) {
            Copy-Item $sourcePath $BackupFolder
        }
    }

    $storyListPath = Join-Path $TiddlersFolder '$__StoryList.tid'
    if (Test-Path $storyListPath) {
        Copy-Item $storyListPath $BackupFolder
    }

    # Backup visibility configs and HistoryList for direct modification
    $editVisPath = Join-Path $TiddlersFolder '$__config_ViewToolbarButtons_Visibility_$__core_ui_Buttons_edit.tid'
    $deleteVisPath = Join-Path $TiddlersFolder '$__config_ViewToolbarButtons_Visibility_$__core_ui_Buttons_delete.tid'
    $historyPath = Join-Path $TiddlersFolder '$__HistoryList.json'
    if (Test-Path $editVisPath) { Copy-Item $editVisPath $BackupFolder }
    if (Test-Path $deleteVisPath) { Copy-Item $deleteVisPath $BackupFolder }
    if (Test-Path $historyPath) { Copy-Item $historyPath $BackupFolder }

    # Backup custom production files
    foreach ($filename in $CustomProductionFiles) {
        $sourcePath = Join-Path $TiddlersFolder $filename
        if (Test-Path $sourcePath) {
            Copy-Item $sourcePath $BackupFolder
            Write-Host "  Backed up $filename"
        }
    }
}

function Modify-Tiddler($filePath, $modifications) {
    if (-not (Test-Path $filePath)) {
        return
    }

    $content = Get-Content $filePath -Raw
    $lines = $content -split "`n"
    $newLines = @()
    $inBody = $false
    $fieldsModified = @{}
    $replaceBody = $false
    $newBodyContent = ""

    if ($modifications.ContainsKey("text")) {
        $replaceBody = $true
        $newBodyContent = $modifications["text"]
    }

    foreach ($line in $lines) {
        if ($line -match "^`r?$" -and -not $inBody) {
            $inBody = $true
            foreach ($field in $modifications.Keys) {
                if ($field -ne "text" -and -not $fieldsModified[$field]) {
                    $newLines += "$field`: $($modifications[$field])"
                }
            }
            $newLines += $line
            if ($replaceBody) {
                $newLines += $newBodyContent
                break
            }
        }
        elseif (-not $inBody) {
            $fieldModified = $false
            foreach ($field in $modifications.Keys) {
                if ($field -ne "text" -and $line -match "^$field`:") {
                    $newLines += "$field`: $($modifications[$field])"
                    $fieldsModified[$field] = $true
                    $fieldModified = $true
                    break
                }
            }
            if (-not $fieldModified) {
                $newLines += $line
            }
        }
        elseif (-not $replaceBody) {
            $newLines += $line
        }
    }

    $newContent = $newLines -join "`n"
    Set-Content $filePath -Value $newContent -NoNewline
}

function Create-ProductionTopbarButtons {
    Write-Host "  Creating production topbar-sidebar-buttons (removing Admin/Tools/More)..."
    $filePath = Join-Path $TiddlersFolder '$__custom_topbar-sidebar-buttons.tid'
    if (-not (Test-Path $filePath)) { return }

    $content = Get-Content $filePath -Raw

    # Remove the Admin, Tools, and More button sections (marked with tc-tab-admin class)
    # Pattern: from "<!-- More -" to the closing "</$button>" including the newlines after
    $content = $content -replace '(?s)<!-- More - Grid icon \(gray/admin\) -->.*?<span class="tc-tab-label">More</span>\r?\n<\/\$button>\r?\n\r?\n', ''
    $content = $content -replace '(?s)<!-- Tools - Wrench icon \(gray/admin\) -->.*?<span class="tc-tab-label">Tools</span>\r?\n<\/\$button>\r?\n\r?\n', ''
    $content = $content -replace '(?s)<!-- Admin Panel - Shield icon \(gray/admin\) -->.*?<span class="tc-tab-label">Admin</span>\r?\n<\/\$button>\r?\n\r?\n', ''

    Set-Content $filePath -Value $content -NoNewline
}

function Create-ProductionCustomTitle {
    Write-Host "  Creating production custom-title (removing edit button)..."
    $filePath = Join-Path $TiddlersFolder '$__custom_ViewTemplate_custom-title.tid'
    if (-not (Test-Path $filePath)) { return }

    $content = Get-Content $filePath -Raw -Encoding UTF8

    # Remove the edit button transclusion from the tiddler controls
    # Change from: share-tiddler, edit, close
    # To: share-tiddler, close
    # Pattern matches: {{||$:/core/ui/Buttons/edit}} followed by newline
    $content = $content -replace '\{\{\|\|\$:/core/ui/Buttons/edit\}\}\r?\n', ''

    Set-Content $filePath -Value $content -NoNewline -Encoding UTF8
}

function Hide-AdminUI {
    Write-Status "Hiding admin UI elements..."
    foreach ($filename in $TiddlersToHide.Keys) {
        $filePath = Join-Path $TiddlersFolder $filename
        $modifications = $TiddlersToHide[$filename]
        Modify-Tiddler $filePath $modifications
    }
    $storyListPath = Join-Path $TiddlersFolder '$__StoryList.tid'
    Set-Content $storyListPath -Value $ProductionStoryList -NoNewline

    # Directly write visibility configs (Modify-Tiddler has issues with simple config files)
    $editVisPath = Join-Path $TiddlersFolder '$__config_ViewToolbarButtons_Visibility_$__core_ui_Buttons_edit.tid'
    $deleteVisPath = Join-Path $TiddlersFolder '$__config_ViewToolbarButtons_Visibility_$__core_ui_Buttons_delete.tid'
    $historyPath = Join-Path $TiddlersFolder '$__HistoryList.json'

    Set-Content $editVisPath -Value "title: `$:/config/ViewToolbarButtons/Visibility/`$:/core/ui/Buttons/edit`n`nhide" -NoNewline
    Set-Content $deleteVisPath -Value "title: `$:/config/ViewToolbarButtons/Visibility/`$:/core/ui/Buttons/delete`n`nhide" -NoNewline
    Set-Content $historyPath -Value $ProductionHistoryList -NoNewline
    Write-Host "  Set edit/delete visibility to hide, cleared HistoryList"

    # Create production versions of topbar files (remove admin buttons)
    Create-ProductionTopbarButtons
    Create-ProductionCustomTitle
}

function Restore-Tiddlers {
    Write-Status "Restoring original tiddlers..."
    if (Test-Path $BackupFolder) {
        # Restore .tid files
        Get-ChildItem $BackupFolder -Filter "*.tid" | ForEach-Object {
            Copy-Item $_.FullName $TiddlersFolder -Force
        }
        # Restore .json files (like HistoryList)
        Get-ChildItem $BackupFolder -Filter "*.json" | ForEach-Object {
            Copy-Item $_.FullName $TiddlersFolder -Force
        }
        # Restore tiddlywiki.info config
        $backupConfig = Join-Path $BackupFolder "tiddlywiki.info"
        $configPath = Join-Path $WikiFolder "tiddlywiki.info"
        if (Test-Path $backupConfig) {
            Copy-Item $backupConfig $configPath -Force
        }
        Remove-Item $BackupFolder -Recurse -Force
    }
}


function Build-Wiki {
    Write-Status "Building vegavaultwiki.html..."

    $outputDir = "$WikiFolder\output"
    if (-not (Test-Path $outputDir)) {
        New-Item -ItemType Directory -Path $outputDir | Out-Null
    }

    & $NodeExe $TiddlyWikiJs $WikiFolder --render '$:/core/save/all' 'vegavaultwiki.html' 'text/plain'

    if ($LASTEXITCODE -ne 0) {
        throw "TiddlyWiki build failed!"
    }

    $sourceFile = "$outputDir\vegavaultwiki.html"
    $destFile = "$GitFolder\vegavaultwiki.html"

    if (Test-Path $sourceFile) {
        Copy-Item $sourceFile $destFile -Force
        Write-Status "Copied to $destFile"
    } else {
        throw "Build output not found"
    }
}

# Main
$exitCode = 0
try {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  PUBLISH WIKI (local only)" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green

    # VegaVault: no elected-officials refresh (legacy step removed).
    Backup-Tiddlers
    Hide-AdminUI
    Build-Wiki

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  WIKI PUBLISHED!" -ForegroundColor Green
    Write-Host "  Output: $GitFolder\vegavaultwiki.html" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
}
catch {
    Write-Host "ERROR: $_" -ForegroundColor Red
    $exitCode = 1
}
finally {
    Restore-Tiddlers
    Write-Host "[PUBLISH] Restore complete" -ForegroundColor Cyan
}

exit $exitCode
