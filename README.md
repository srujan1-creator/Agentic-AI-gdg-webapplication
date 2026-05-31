# 🎙️ VibeVoice CX - GDG Agentic Premier League (APL) Hyderabad

Welcome to **VibeVoice CX**, an ultra-premium, voice-activated Guest Concierge and Real-time Customer Experience (CRM) platform designed specifically for the **GDG Agentic Premier League (APL) Hyderabad** event at *The Park, Hyderabad*.

This system brings a sleek, futuristic **3D holographic command center** to life, allowing event coordinators and attendees to interact with real-time analytics, speaker schedules, ticket management, and sentiment tracking using direct natural speech commands.

---

## ✨ Key Features

- **🌐 Futuristic 3D Holographic Viewport**:
  - Two parallel-tilted isometric 3D smartphone mockups (Left for UX interface, Right for UI Analytics Dashboard).
  - Floating status and metric cards suspended in front of the screens (Sentiment Stats, Real-time Orders, Attendee Profiles).
  - Connected by elegant, glowing, dynamic dotted Bezier curves drawn in real-time SVGs.
- **🎙️ Advanced Web Speech Engine**:
  - **Speech Recognition**: Click the floating microphone to speak direct commands (e.g., "show speaker list", "get event status", "list registrants").
  - **Speech Synthesis (Text-to-Speech)**: The AI reads out system status reports, announcements, and sentiment metrics with high-quality synthesized voice prompts.
- **📈 Sound-Reactive Visualization**:
  - A real-time canvas-based orbital plasma core with radial energy gradients, animated bezier tendrils, and golden orbital rings that pulse and react when voice commands are active.
- **🔄 Live Database Synchronizations**:
  - Seamless FastAPI backend powered by a SQLite database (`apl_cx.db`).
  - Tracks live ticket registrations, complaint statuses, real-time feedback sentiment scores, and order counts.
- **🚀 One-Click GCP Serverless Deploy**:
  - Completely containerized and production-ready (`Dockerfile`) with an interactive PowerShell script (`deploy-gcp.ps1`) to compile and deploy serverless to Google Cloud Run in minutes.

---

## 🛠️ Architecture & Tech Stack

- **Backend**: FastAPI (Python 3.11+) - lightweight, ultra-fast asynchronous execution.
- **Database**: SQLite (SQLAlchemy ORM) with automatic seeding on first startup.
- **Frontend**: 
  - Standard HTML5 and Vanilla CSS3 featuring glassmorphism, 3D CSS transforms (`preserve-3d`), and custom HSL gradients.
  - Interactive vanilla JavaScript utilizing the native web speech API and HTML5 Canvas API.
- **Deployment**: Google Cloud Run (Serverless), Google Cloud Build, Docker.

---

## 🚀 Local Setup & Installation

Follow these quick steps to get VibeVoice CX running on your local machine:

1. **Clone the Repository**:
   ```bash
   git clone https://github.com/srujan1-creator/Agentic-AI-gdg-webapplication.git
   cd Agentic-AI-gdg-webapplication
   ```

2. **Set Up a Virtual Environment & Dependencies**:
   ```bash
   python -m venv venv
   venv\Scripts\activate      # On Windows
   source venv/bin/activate   # On macOS/Linux
   pip install -r requirements.txt
   ```

3. **Start the Application Server**:
   ```bash
   uvicorn main:app --reload --port 8000
   ```

4. **Access the App**:
   - Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) in your web browser.
   - Click the **✨ 3D Hologram** button in the top navigation to view the full 3D interactive command center!

---

## ☁️ Google Cloud Deployment (Serverless)

We have built a fully automated deployment pipeline for Google Cloud Run:

1. Ensure the **Google Cloud SDK** is installed on your machine.
2. Run the interactive deployment script in PowerShell:
   ```powershell
   .\deploy-gcp.ps1
   ```
3. Input your GCP Project ID when prompted. The script will:
   - Log you into your Google Account.
   - Configure the active project.
   - Enable Cloud Run and Cloud Build services in your project.
   - Submit the project folder to **Google Cloud Build** (compiling the container directly in the cloud so you don't need Docker installed locally!).
   - Deploy the container serverless to **Google Cloud Run** and output the final live HTTPS link!

---

## 🌟 Voice Command Guide

Once you activate the microphone, try speaking these commands:
- *"Show registrants"* or *"List attendees"* -> Displays the latest ticket registrations.
- *"Event status"* -> Plays a voice status report about current registrations and complaints.
- *"Register attendee"* -> Launches a dialog to register a new user.
- *"Complaints status"* -> Summarizes active customer service issues.

---

*Developed with ❤️ for the GDG Agentic Premier League (APL) Hyderabad event.*
