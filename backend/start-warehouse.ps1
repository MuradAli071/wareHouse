param(
    [string]$ServerIPv4 = '192.168.100.149'
)

$ErrorActionPreference = 'Stop'

$backendDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$repositoryDirectory = Split-Path -Parent $backendDirectory
$environmentFile = Join-Path $backendDirectory '.env'
$logDirectory = Join-Path $env:LOCALAPPDATA 'WarehouseAssetManagement\logs'
$logPath = $null

try {
    New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
    $logPath = Join-Path $logDirectory ("warehouse-server-{0}.log" -f (Get-Date -Format 'yyyy-MM-dd'))
    Add-Content -LiteralPath $logPath -Value ("[{0}] Checking production startup requirements." -f (Get-Date -Format o))

    if (-not (Test-Path -LiteralPath $environmentFile)) {
        throw 'backend/.env is missing. Create and configure it before starting the production server.'
    }

    $port = 5000
    $portSetting = Get-Content -LiteralPath $environmentFile |
        Where-Object { $_ -match '^\s*PORT=(\d+)\s*$' } |
        Select-Object -First 1
    if ($portSetting -match '^\s*PORT=(\d+)\s*$') {
        $port = [int]$Matches[1]
    }

    $expectedOrigin = "http://${ServerIPv4}:$port"
    $clientOrigin = $null
    $secureCookieSetting = $null
    $sameSiteSetting = 'strict'
    foreach ($line in (Get-Content -LiteralPath $environmentFile)) {
        if ($line -match '^\s*CLIENT_ORIGIN=(.+?)\s*$') {
            $clientOrigin = $Matches[1]
        } elseif ($line -match '^\s*SESSION_COOKIE_SECURE=(.+?)\s*$') {
            $secureCookieSetting = $Matches[1].ToLowerInvariant()
        } elseif ($line -match '^\s*SESSION_COOKIE_SAME_SITE=(.+?)\s*$') {
            $sameSiteSetting = $Matches[1].ToLowerInvariant()
        }
    }
    if ($clientOrigin -ne $expectedOrigin) {
        throw "CLIENT_ORIGIN must exactly match $expectedOrigin for this same-origin HTTP deployment."
    }
    if ($secureCookieSetting -ne 'false') {
        throw 'SESSION_COOKIE_SECURE must be false for this plain-HTTP LAN deployment.'
    }
    if ($sameSiteSetting -ne 'strict') {
        throw 'SESSION_COOKIE_SAME_SITE must be strict for this same-origin LAN deployment.'
    }

    $serverAddress = Get-NetIPAddress -AddressFamily IPv4 -IPAddress $ServerIPv4 -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if (-not $serverAddress) {
        throw "This computer does not currently have the configured server IPv4 address $ServerIPv4."
    }
    $networkProfile = Get-NetConnectionProfile -InterfaceIndex $serverAddress.InterfaceIndex -ErrorAction Stop
    if ($networkProfile.NetworkCategory -ne 'Private') {
        throw 'The server network is not classified Private. Run configure-warehouse-firewall.ps1 as Administrator on the trusted warehouse LAN first.'
    }

    $frontendIndex = Join-Path $repositoryDirectory 'frontend\dist\index.html'
    if (-not (Test-Path -LiteralPath $frontendIndex)) {
        throw 'The production frontend build is missing. Run the production build command in README first.'
    }

    $node = Get-Command node.exe -ErrorAction Stop
    $nodePath = [System.IO.Path]::GetFullPath($node.Source)
    foreach ($rule in (Get-NetFirewallRule -Direction Inbound -Enabled True -Action Allow -ErrorAction SilentlyContinue)) {
        $applicationFilter = $rule | Get-NetFirewallApplicationFilter
        if (
            $applicationFilter.Program -and
            $applicationFilter.Program -ne 'Any' -and
            [System.IO.Path]::GetFullPath($applicationFilter.Program) -ieq $nodePath -and
            (@($rule.Profile) -contains 'Any' -or @($rule.Profile) -contains 'Public')
        ) {
            throw 'An enabled Public-profile inbound Node.js firewall rule still exists. Run configure-warehouse-firewall.ps1 as Administrator before starting.'
        }
    }

    $firewallRule = Get-NetFirewallRule -DisplayName 'Warehouse Asset Management - Private LAN' -ErrorAction SilentlyContinue
    if (@($firewallRule).Count -ne 1) {
        throw 'The required Private-profile firewall rule is missing or ambiguous. Run configure-warehouse-firewall.ps1 as Administrator first.'
    }
    $portFilter = $firewallRule | Get-NetFirewallPortFilter
    $applicationFilter = $firewallRule | Get-NetFirewallApplicationFilter
    $addressFilter = $firewallRule | Get-NetFirewallAddressFilter
    if (
        $firewallRule.Enabled -ne 'True' -or
        $firewallRule.Action -ne 'Allow' -or
        (@($firewallRule.Profile) -notcontains 'Private') -or
        (@($firewallRule.Profile) -contains 'Public') -or
        $applicationFilter.Program -ne $nodePath -or
        $portFilter.Protocol -ne 'TCP' -or
        (@($portFilter.LocalPort) -notcontains [string]$port) -or
        (@($addressFilter.RemoteAddress) -notcontains 'LocalSubnet')
    ) {
        throw 'The warehouse firewall rule does not match the required Private TCP port and local-subnet settings.'
    }

    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
    if ($listener) {
        $processIds = ($listener.OwningProcess | Sort-Object -Unique) -join ', '
        throw "Port $port is already in use by PID(s) $processIds. Stop the existing server before starting another instance."
    }

    $env:NODE_ENV = 'production'
    $env:HOST = '0.0.0.0'
    $env:PORT = [string]$port

    Set-Location -LiteralPath $backendDirectory
    Add-Content -LiteralPath $logPath -Value ("[{0}] Starting Warehouse Asset Management on {1}:{2}." -f (Get-Date -Format o), $ServerIPv4, $port)
    & $node.Source '.\server.js' *>> $logPath
    $exitCode = $LASTEXITCODE
    Add-Content -LiteralPath $logPath -Value ("[{0}] Server process exited with code {1}." -f (Get-Date -Format o), $exitCode)
    if ($exitCode -ne 0) {
        exit $exitCode
    }
}
catch {
    if ($logPath) {
        Add-Content -LiteralPath $logPath -Value ("[{0}] Startup error: {1}" -f (Get-Date -Format o), $_.Exception.Message)
    }
    throw
}
