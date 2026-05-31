# Interactive Google Cloud Run Deployment Automation Script
# Tailor-made for VibeVoice CX on Windows systems

$ErrorActionPreference = "Stop"

Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host "   VibeVoice CX - Google Cloud Run Deployment Automator  " -ForegroundColor Cyan
Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host ""

# Check for gcloud CLI installation
if (!(Get-Command "gcloud" -ErrorAction SilentlyContinue)) {
    Write-Host "❌ Error: Google Cloud SDK (gcloud CLI) is not installed on your system!" -ForegroundColor Red
    Write-Host "Please download and install the SDK from:" -ForegroundColor Yellow
    Write-Host "👉 https://cloud.google.com/sdk/docs/install" -ForegroundColor Blue
    Write-Host ""
    Write-Host "Once installed, restart your terminal and run this script again." -ForegroundColor Yellow
    Exit
}

Write-Host "✔ Google Cloud SDK detected." -ForegroundColor Green
Write-Host ""

# Request Project ID from the user
$GCP_PROJECT_ID = Read-Host "Input your Google Cloud Project ID"
if (-not $GCP_PROJECT_ID) {
    Write-Host "❌ Error: Project ID cannot be empty!" -ForegroundColor Red
    Exit
}

Write-Host "Using GCP Project: $GCP_PROJECT_ID" -ForegroundColor Cyan
Write-Host ""

# 1. Login & Configure
Write-Host "🔑 Step 1: Logging in to your Google Account..." -ForegroundColor Yellow
gcloud auth login

Write-Host "🌐 Step 2: Configuring active GCP project..." -ForegroundColor Yellow
gcloud config set project $GCP_PROJECT_ID

Write-Host "🔌 Step 3: Enabling required GCP services (Cloud Build & Cloud Run)..." -ForegroundColor Yellow
gcloud services enable run.googleapis.com cloudbuild.googleapis.com

# 2. Build Container using GCP Cloud Build (eliminates local docker requirement!)
Write-Host "📦 Step 4: Submitting build to Google Cloud Build (Serverless Container compilation)..." -ForegroundColor Yellow
Write-Host "This will build the container on Google Cloud servers so you don't need Docker installed locally!" -ForegroundColor Gray
gcloud builds submit --tag gcr.io/${GCP_PROJECT_ID}/vibevoice-cx

# 3. Deploy to Google Cloud Run
Write-Host "🚀 Step 5: Deploying Container to Google Cloud Run (Serverless Web App)..." -ForegroundColor Yellow
gcloud run deploy vibevoice-cx `
    --image gcr.io/${GCP_PROJECT_ID}/vibevoice-cx `
    --platform managed `
    --region us-central1 `
    --allow-unauthenticated `
    --max-instances 3

Write-Host ""
Write-Host "=========================================================" -ForegroundColor Green
Write-Host "   🎉 VibeVoice CX Successfully Deployed to GCP!          " -ForegroundColor Green
Write-Host "=========================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Your live server URL will be printed above in the Cloud Run output." -ForegroundColor Yellow
Write-Host "Share this URL with the hackathon judges! 🏏✨" -ForegroundColor Cyan
