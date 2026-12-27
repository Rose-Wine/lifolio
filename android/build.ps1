param(
    [long]$Revision = 0,
    [switch]$PrebuiltClient,
    [string]$Sdk = 'C:\Program Files (x86)\Android\android-sdk',
    [string]$Jdk = 'C:\Program Files (x86)\Android\openjdk\jdk-17.0.14'
)
$ErrorActionPreference = 'Stop'
function Invoke-BuildTool($tool) {
    & $tool @args
    if ($LASTEXITCODE -ne 0) { throw "$tool failed with exit code $LASTEXITCODE" }
}
$out = "$PSScriptRoot\build"
$work = "$out\$([guid]::NewGuid())"
$tools = "$Sdk\build-tools\35.0.0"
$platform = "$Sdk\platforms\android-35\android.jar"
$client = "$PSScriptRoot\..\client"
$signer = "$tools\lib\apksigner.jar"
$java = "$Jdk\bin\java.exe"
New-Item -ItemType Directory -Force -Path "$work\res\drawable-nodpi","$work\classes","$work\dex" | Out-Null
if (!$PrebuiltClient) { Invoke-BuildTool npm.cmd --prefix $client run build }
Copy-Item "$client\public\lifolio-512.png" "$work\res\drawable-nodpi\lifolio.png"
Invoke-BuildTool "$tools\aapt2.exe" compile --dir "$work\res" -o "$work\resources.zip"
Invoke-BuildTool "$tools\aapt2.exe" link -I $platform --manifest "$PSScriptRoot\AndroidManifest.xml" -o "$work\unsigned.apk" "$work\resources.zip"
$sources = (Get-ChildItem "$PSScriptRoot\src\*.java").FullName
Invoke-BuildTool "$Jdk\bin\javac.exe" --release 17 -encoding UTF-8 -classpath $platform -d "$work\classes" @sources
Invoke-BuildTool "$Jdk\bin\jar.exe" --create --file "$work\classes.jar" -C "$work\classes" .
Invoke-BuildTool $java -cp "$tools\lib\d8.jar" com.android.tools.r8.D8 --min-api 34 --lib $platform --output "$work\dex" "$work\classes.jar"
# jar preserves Android's forward slashes for nested web assets on Windows.
Copy-Item "$client\dist" "$work\assets" -Recurse
[IO.File]::WriteAllText("$work\assets\revision.txt", "$Revision")
Invoke-BuildTool "$Jdk\bin\jar.exe" --update --file "$work\unsigned.apk" -C "$work\dex" classes.dex -C $work assets
$entries = Invoke-BuildTool "$Jdk\bin\jar.exe" --list --file "$work\unsigned.apk"
foreach ($file in Get-ChildItem "$work\assets" -Recurse -File) {
    $entry = $file.FullName.Substring($work.Length+1).Replace('\','/')
    if ($entries -cnotcontains $entry) { throw "Missing APK asset $entry" }
}
Invoke-BuildTool "$tools\zipalign.exe" -f 4 "$work\unsigned.apk" "$work\aligned.apk"
$key = "$out\lifolio-test.jks"
$pass = "$out\signing.pass"
if (!(Test-Path $key)) {
    if ($env:CI -or $Revision -gt 0) { throw 'Release signing key missing' }
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [IO.File]::WriteAllText($pass,[Convert]::ToBase64String($bytes))
    Invoke-BuildTool "$Jdk\bin\keytool.exe" -genkeypair -keystore $key '-storepass:file' $pass '-keypass:file' $pass -alias lifolio -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Lifolio Local Test'
}
Invoke-BuildTool $java -jar $signer sign --ks $key --ks-pass "file:$pass" --out "$out\Lifolio.apk" "$work\aligned.apk"
Invoke-BuildTool $java -jar $signer verify --verbose "$out\Lifolio.apk"
Invoke-BuildTool "$tools\zipalign.exe" -c 4 "$out\Lifolio.apk"
$version = ([xml](Get-Content -Raw "$PSScriptRoot\AndroidManifest.xml")).manifest.versionCode
if (!$version) { throw 'Missing native version' }
Invoke-BuildTool "$Jdk\bin\javac.exe" --release 17 -encoding UTF-8 -d "$work\checks" "$PSScriptRoot\src\UpdateInfo.java" "$PSScriptRoot\tools\SignUpdate.java"
Invoke-BuildTool $java -cp "$work\checks" app.lifolio.journal.SignUpdate $out $version $Revision
Write-Output "$out\Lifolio.apk"
