# SHANNON command line: installer for Windows.
#   irm https://github.com/Shannon-Tool/shannon-cli/releases/latest/download/install.ps1 | iex
param(
  [string]$Version = $env:SHANNON_VERSION,
  [switch]$NoModifyPath,
  [switch]$NoSignIn
)

function Install-Shannon {
  param([string]$Version, [bool]$ModifyPath, [bool]$SignIn)
  $ErrorActionPreference = 'Stop'
  # The progress bar of Invoke-WebRequest makes a download many times slower.
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $site = if ($env:SHANNON_INSTALL_SITE) { $env:SHANNON_INSTALL_SITE } else { 'https://shannon-ai.com' }
  $channel = if ($env:SHANNON_INSTALL_CHANNEL) { $env:SHANNON_INSTALL_CHANNEL } else { 'latest' }
  # Set in the copy that comes with a GitHub release: that one downloads from there.
  $releases = 'https://github.com/Shannon-Tool/shannon-cli/releases'
  $dir = Join-Path $env:USERPROFILE '.shannon\bin'
  $exe = Join-Path $dir 'shannon.exe'

  # PROCESSOR_ARCHITEW6432 is the real one when a 32-bit or emulated PowerShell runs this.
  $cpu = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
  if ("$env:PROCESSOR_IDENTIFIER" -like 'ARM*') { $cpu = 'ARM64' }
  switch ($cpu) {
    'AMD64' { $target = 'windows-x64' }
    'ARM64' { $target = 'windows-arm64' }
    default { throw "SHANNON does not run on $cpu processors." }
  }
  if ($target -eq 'windows-x64') {
    $avx2 = $false
    try {
      $kernel = Add-Type -MemberDefinition '[DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(int feature);' -Name ShannonCpu -Namespace Shannon -PassThru
      $avx2 = $kernel::IsProcessorFeaturePresent(40)
    } catch { }
    if (-not $avx2) { $target = 'windows-x64-baseline' }
  }

  if ($Version) { $Version = $Version -replace '^v', '' }
  elseif ($releases) {
    $latest = "$releases/latest" -replace '^https://github.com/', 'https://api.github.com/repos/'
    $Version = (Invoke-RestMethod -UseBasicParsing $latest).tag_name -replace '^v', ''
  }
  else { $Version = "$(Invoke-RestMethod -UseBasicParsing "$site/api/cli/latest?channel=$channel&format=text")".Trim() }
  if ($Version -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*$') { throw "$site gave no usable version." }

  $file = "shannon-$target.zip"
  $base = "$site/api/cli/download/$channel/$Version"
  if ($releases) { $base = "$releases/download/v$Version" }
  $work = Join-Path ([IO.Path]::GetTempPath()) ("shannon-install-" + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $work | Out-Null
  try {
    Write-Host 'Installing ' -NoNewline
    Write-Host 'SHANNON' -ForegroundColor Red -NoNewline
    Write-Host " $Version ($target)"
    $sums = Join-Path $work 'SHA256SUMS'
    $zip = Join-Path $work $file
    try { Invoke-WebRequest -UseBasicParsing "$base/SHA256SUMS" -OutFile $sums } catch { throw "Version $Version is not available." }
    Invoke-WebRequest -UseBasicParsing "$base/$file" -OutFile $zip
    $wanted = Get-Content $sums | ForEach-Object { $part = $_ -split '\s+'; if ($part[1] -eq $file) { $part[0] } } | Select-Object -First 1
    if (-not $wanted) { throw "There is no build for $target in version $Version." }
    if ((Get-FileHash -Algorithm SHA256 $zip).Hash -ne $wanted) {
      throw 'The download is damaged (its checksum does not match). Nothing was installed.'
    }
    Expand-Archive -Path $zip -DestinationPath $work -Force
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $new = Join-Path $dir '.shannon.new.exe'
    Copy-Item (Join-Path $work 'shannon.exe') $new -Force
    if (Test-Path $exe) {
      # Windows lets a running program be renamed but not replaced.
      Get-ChildItem $dir -Filter '.shannon.old-*' -Force -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
      Move-Item $exe (Join-Path $dir ('.shannon.old-' + [Guid]::NewGuid().ToString('N') + '.exe')) -Force
    }
    Move-Item $new $exe -Force
    $license = Join-Path $work 'LICENSE'
    if (Test-Path $license) { Copy-Item $license (Join-Path $env:USERPROFILE '.shannon\LICENSE') -Force }
  } finally {
    Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
  }
  & $exe --version | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "SHANNON was installed but does not start. Tell us at $site/support." }

  if ($ModifyPath) {
    # Read and written unexpanded, so entries such as %USERPROFILE% in the person's PATH survive.
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
    $path = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    if (($path -split ';') -notcontains $dir) {
      $key.SetValue('Path', (@($dir) + ($path -split ';' | Where-Object { $_ }) -join ';'), [Microsoft.Win32.RegistryValueKind]::ExpandString)
      # Setting any variable through .NET tells open windows that the environment changed.
      [Environment]::SetEnvironmentVariable('SHANNON_PATH_REFRESH', '1', 'User')
      [Environment]::SetEnvironmentVariable('SHANNON_PATH_REFRESH', $null, 'User')
    }
    $key.Close()
    if (($env:Path -split ';') -notcontains $dir) { $env:Path = "$dir;$env:Path" }
  }

  Write-Host ''
  Write-Host 'SHANNON' -ForegroundColor Red -NoNewline
  Write-Host " is installed: $exe"
  if ($SignIn -and -not $env:CI -and -not $env:SHANNON_API_KEY -and [Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
    $answer = Read-Host 'Sign in now? [Y/n]'
    if ($answer -eq '' -or $answer -match '^[Yy]') {
      & $exe auth login
      if ($LASTEXITCODE -ne 0) { Write-Host 'You can sign in later with: shannon auth login' }
    }
  }
  Write-Host ''
  Write-Host 'Start it in any project:'
  Write-Host '  cd my-project'
  Write-Host '  shannon'
  Write-Host "Guide: $site/docs/cli"
}

try {
  Install-Shannon -Version $Version -ModifyPath (-not $NoModifyPath) -SignIn (-not ($NoSignIn -or $NoModifyPath))
} catch {
  Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
  # `exit` would close the window of someone who pasted the one-line command.
  if ($PSCommandPath) { exit 1 }
}
