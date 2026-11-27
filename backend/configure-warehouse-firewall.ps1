param(
    [string]$InterfaceAlias = 'Wi-Fi',
    [string]$ServerIPv4 = '192.168.100.149',
    [int]$Port = 5000
)

$ErrorActionPreference = 'Stop'
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Run this script from an elevated PowerShell window (Run as administrator).'
}

$node = (Get-Command node.exe -ErrorAction Stop).Source
$nodePath = [System.IO.Path]::GetFullPath($node)
$configuration = Get-NetIPConfiguration -InterfaceAlias $InterfaceAlias -ErrorAction Stop
$configuredAddress = $configuration.IPv4Address |
    Where-Object { $_.IPAddress -eq $ServerIPv4 } |
    Select-Object -First 1
if (-not $configuredAddress) {
    throw "The selected interface does not currently have $ServerIPv4. Confirm the LAN address and update the script arguments."
}

$ruleName = 'Warehouse Asset Management - Private LAN'
$existingRule = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if (@($existingRule).Count -gt 1) {
    throw "Multiple firewall rules named '$ruleName' exist. Inspect them in Windows Defender Firewall before continuing."
}

$nodePublicRules = @()
foreach ($rule in (Get-NetFirewallRule -Direction Inbound -Enabled True -Action Allow -ErrorAction SilentlyContinue)) {
    $applicationFilter = $rule | Get-NetFirewallApplicationFilter
    if (
        $applicationFilter.Program -and
        $applicationFilter.Program -ne 'Any' -and
        [System.IO.Path]::GetFullPath($applicationFilter.Program) -ieq $nodePath -and
        (@($rule.Profile) -contains 'Any' -or @($rule.Profile) -contains 'Public')
    ) {
        if ($rule.PolicyStoreSourceType -ne 'Local') {
            throw "Node.js Public firewall rule '$($rule.DisplayName)' is policy-managed. Ask the network administrator to restrict it to Private."
        }
        $portFilter = $rule | Get-NetFirewallPortFilter
        if (@($portFilter.LocalPort) -notcontains 'Any') {
            throw "Node.js Public firewall rule '$($rule.DisplayName)' is not a broad any-port rule. Inspect it manually before continuing."
        }
        $nodePublicRules += $rule
    }
}

$applicationRuleMatches = $false
if ($existingRule) {
    $portFilter = $existingRule | Get-NetFirewallPortFilter
    $applicationFilter = $existingRule | Get-NetFirewallApplicationFilter
    $addressFilter = $existingRule | Get-NetFirewallAddressFilter
    $applicationRuleMatches =
        $existingRule.Enabled -eq 'True' -and
        $existingRule.Action -eq 'Allow' -and
        (@($existingRule.Profile) -contains 'Private') -and
        $applicationFilter.Program -and
        ([System.IO.Path]::GetFullPath($applicationFilter.Program) -ieq $nodePath) -and
        $portFilter.Protocol -eq 'TCP' -and
        (@($portFilter.LocalPort) -contains [string]$Port) -and
        (@($addressFilter.RemoteAddress) -contains 'LocalSubnet')
    if (-not $applicationRuleMatches) {
        throw "The existing firewall rule '$ruleName' does not match the required Private-only settings. Inspect it manually; it was not changed."
    }
}

foreach ($rule in $nodePublicRules) {
    Set-NetFirewallRule -Name $rule.Name -Enabled False
}

$profile = Get-NetConnectionProfile -InterfaceIndex $configuration.InterfaceIndex -ErrorAction Stop
if ($profile.NetworkCategory -ne 'Private') {
    Set-NetConnectionProfile -InterfaceIndex $configuration.InterfaceIndex -NetworkCategory Private
}

if (-not $applicationRuleMatches) {
    New-NetFirewallRule `
        -DisplayName $ruleName `
        -Description 'Allow the warehouse web application only from the local subnet on the Private network profile.' `
        -Direction Inbound `
        -Action Allow `
        -Protocol TCP `
        -LocalPort $Port `
        -Program $nodePath `
        -Profile Private `
        -RemoteAddress LocalSubnet `
        -EdgeTraversalPolicy Block | Out-Null
    Write-Output "Added the Private-profile TCP/$Port firewall rule."
} else {
    Write-Output "Verified the existing Private-profile TCP/$Port firewall rule."
}

Write-Output "Private network profile enabled for $InterfaceAlias ($ServerIPv4)."
Write-Output "Disabled $($nodePublicRules.Count) existing broad Public-profile node.exe allow rule(s)."
Write-Output 'The warehouse rule is limited to the local subnet and node.exe.'
Write-Output 'No Public-profile firewall rule was added.'
