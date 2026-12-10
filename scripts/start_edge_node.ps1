<#
.SYNOPSIS
    Arranca el nodo perimetral local opcional de PulsoBQ (20 GB RAM + GPU integrada Vega 7).
.DESCRIPTION
    Perfiles:
      - light (por defecto): qvac-local (:3010 TTS+Whisper+RAG) + vision_worker (:8090 YOLOv8n). (~2.5 GB RAM)
      - full: light + Docker Compose FZAP WhatsApp (:8085). (~3.5 GB RAM)
      - p2p: light + instrucciones/validación de vigia_edge.py y túnel P2P Holesail.
    No modifica .env ni requiere credenciales externas para iniciar.
#>
param(
    [ValidateSet("light", "full", "p2p")]
    [string]$Profile = "light"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$QvacLocalDir = Join-Path $RepoRoot "apps\api\src\infrastructure\qvac-local"
$VisionDir = Join-Path $RepoRoot "apps\vision"

Write-Host "=== PulsoBQ Nodo Local Híbrido (Perfil: $Profile) ===" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js no está disponible en PATH."
}

if (-not (Test-Path (Join-Path $QvacLocalDir "node_modules"))) {
    Write-Host "[!] Dependencias de qvac-local no instaladas. Ejecuta:" -ForegroundColor Yellow
    Write-Host "    npm install --prefix apps/api/src/infrastructure/qvac-local --workspaces=false"
} else {
    Write-Host "[OK] Iniciando qvac-local en http://127.0.0.1:3010 ..." -ForegroundColor Green
    Start-Process -FilePath "npm" `
        -ArgumentList "start", "--prefix", $QvacLocalDir, "--workspaces=false" `
        -WorkingDirectory $RepoRoot `
        -WindowStyle Minimized
}

$VenvPython = Join-Path $VisionDir ".venv\Scripts\python.exe"
$PythonBin = if (Test-Path $VenvPython) { $VenvPython } else { "python" }
if (-not (Get-Command $PythonBin -ErrorAction SilentlyContinue)) {
    Write-Host "[!] Python/venv de visión no encontrado en apps/vision/.venv. Visión Edge queda omitida." -ForegroundColor Yellow
} else {
    Write-Host "[OK] Iniciando vision_worker (YOLOv8n) en http://127.0.0.1:8090 ..." -ForegroundColor Green
    Start-Process -FilePath $PythonBin `
        -ArgumentList "-m", "uvicorn", "vision_worker:app", "--host", "127.0.0.1", "--port", "8090" `
        -WorkingDirectory $VisionDir `
        -WindowStyle Minimized
}

if ($Profile -eq "full") {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Write-Host "[!] Docker no encontrado; FZAP (:8085) no pudo iniciarse automáticamente." -ForegroundColor Yellow
    } else {
        Write-Host "[OK] Levantando contenedor FZAP WhatsApp en http://127.0.0.1:8085 ..." -ForegroundColor Green
        docker compose -f (Join-Path $RepoRoot "docker-compose.edge.yml") up -d
        if ($LASTEXITCODE -ne 0) {
            throw "Falló docker compose -f docker-compose.edge.yml up -d"
        }
    }
}

if ($Profile -eq "p2p") {
    Write-Host "[P2P] Para monitoreo continuo de vigía en borde ejecuta en otra terminal:" -ForegroundColor Cyan
    Write-Host "      $PythonBin apps/vision/vigia_edge.py --help"
    Write-Host "[P2P] Para exponer PulsoBQ sin nube comercial:" -ForegroundColor Cyan
    Write-Host "      npx holesail --live 5173"
}

Write-Host ""
Write-Host "Salud esperada de workers opcionales:" -ForegroundColor Cyan
Write-Host "  - qvac-local    : http://127.0.0.1:3010/health  (QVAC_LOCAL_ENABLED=true)"
Write-Host "  - vision_worker : http://127.0.0.1:8090/health  (VISION_WORKER_ENABLED=true)"
if ($Profile -eq "full") {
    Write-Host "  - fzap WhatsApp : http://127.0.0.1:8085         (FZAP_API_URL=http://127.0.0.1:8085)"
}
