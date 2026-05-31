import os
from contextlib import asynccontextmanager
from typing import Dict, Any, List
from fastapi import FastAPI, Depends, HTTPException, status, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func

# Local imports
from database import init_db, seed_db, get_db, Attendee, SupportTicket, ServiceOrder, ScheduleItem, FAQ, CallLog
from agent import AgentOrchestrator

# Initialize the global Gemini Orchestrator
orchestrator = AgentOrchestrator()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Handles startup and shutdown lifecycles: initializes & seeds SQLite tables.
    """
    print("[VibeVoice CX] Starting application lifecycle...")
    init_db()
    seed_db()
    yield
    print("[VibeVoice CX] Shutting down application lifecycle...")

# Create FastAPI Instance
app = FastAPI(
    title="VibeVoice CX - Voice-First Agentic Guest Concierge",
    description="State of the art customer experience guest coordinator for GDG APL Hyderabad",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS (Cross-Origin Resource Sharing)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure folders exist
os.makedirs("static/css", exist_ok=True)
os.makedirs("static/js", exist_ok=True)
os.makedirs("templates", exist_ok=True)

# Mount static folder
app.mount("/static", StaticFiles(directory="static"), name="static")

# Templates engine configuration
templates = Jinja2Templates(directory="templates")


# --- Request/Response Pydantic Schemas ---

class ChatRequest(BaseModel):
    transcript: str = Field(..., description="The user voice speech transcript")
    mode: str = Field("concierge", description="Operating mode: 'concierge' or 'commentary'")
    model_name: str = Field("gemini-2.5-flash", description="Gemini model to execute")


class KeyRequest(BaseModel):
    api_key: str = Field(..., description="User provided Gemini API Key")


class AttendeeCreate(BaseModel):
    name: str
    email: str
    company: str = None
    role: str = None


class TicketCreate(BaseModel):
    description: str
    priority: str = "Medium"
    location: str = "General"


class OrderCreate(BaseModel):
    item_name: str
    quantity: int = 1
    location: str


class FAQCreate(BaseModel):
    question: str
    answer: str


# --- Core Web & HTML Routes ---

@app.get("/", response_class=HTMLResponse)
async def get_index(request: Request):
    """Renders the main interactive glassmorphic guest concierge portal & CRM dashboard."""
    # Read if API key is active in env to display status in UI
    has_api_key = bool(orchestrator.api_key or os.getenv("GEMINI_API_KEY"))
    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={"has_api_key": has_api_key}
    )


# --- Core AI Agent API Endpoints ---

@app.post("/api/chat")
async def chat_interaction(payload: ChatRequest, db: Session = Depends(get_db)):
    """
    Coordinates voice transcripts, runs real-time sentiment analysis, 
    executes operations databases tool calling, and logs results.
    """
    try:
        agent_res = orchestrator.process_voice_query(
            db=db,
            transcript=payload.transcript,
            mode=payload.mode,
            model_name=payload.model_name
        )
        return {
            "success": True,
            "data": {
                "response_text": agent_res.response_text,
                "sentiment": agent_res.sentiment,
                "sentiment_score": agent_res.sentiment_score,
                "urgency": agent_res.urgency,
                "action_taken": agent_res.action_taken,
                "action_details": agent_res.action_details
            }
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error executing agent flow: {str(e)}"
        )


@app.post("/api/config/key")
async def set_runtime_key(payload: KeyRequest):
    """Allows user to paste their own Gemini API Key dynamically from the UI Settings."""
    if not payload.api_key.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="API Key cannot be empty."
        )
    
    success = orchestrator.update_key(payload.api_key.strip())
    if success:
        return {"success": True, "message": "Gemini API Key successfully updated."}
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to register Gemini client with provided API key."
        )


# --- Analytics & CRM Dashboard APIs ---

@app.get("/api/dashboard/stats")
async def get_dashboard_stats(db: Session = Depends(get_db)):
    """Computes instant operational stats and live logs for the analytics board."""
    try:
        total_attendees = db.query(Attendee).count()
        total_tickets = db.query(SupportTicket).count()
        open_tickets = db.query(SupportTicket).filter(SupportTicket.status == "Open").count()
        total_orders = db.query(ServiceOrder).count()
        pending_orders = db.query(ServiceOrder).filter(ServiceOrder.status == "Pending").count()
        
        # Calculate average sentiment score from call logs
        avg_sentiment = db.query(func.avg(CallLog.sentiment_score)).scalar()
        avg_sentiment = round(avg_sentiment, 2) if avg_sentiment is not None else 3.0
        
        # Pull latest 5 calls for live transcription ticker
        latest_calls = db.query(CallLog).order_index = CallLog.id.desc()
        latest_calls = db.query(CallLog).order_by(CallLog.id.desc()).limit(5).all()
        calls_list = [c.to_dict() for c in latest_calls]

        return {
            "success": True,
            "stats": {
                "total_attendees": total_attendees,
                "total_tickets": total_tickets,
                "open_tickets": open_tickets,
                "total_orders": total_orders,
                "pending_orders": pending_orders,
                "avg_sentiment": avg_sentiment
            },
            "recent_calls": calls_list
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# --- Attendees REST CRUD ---

@app.get("/api/attendees")
async def list_attendees(db: Session = Depends(get_db)):
    items = db.query(Attendee).order_by(Attendee.id.desc()).all()
    return [i.to_dict() for i in items]

@app.post("/api/attendees")
async def register_new_attendee(payload: AttendeeCreate, db: Session = Depends(get_db)):
    existing = db.query(Attendee).filter(Attendee.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email is already registered.")
    
    new_item = Attendee(
        name=payload.name,
        email=payload.email,
        company=payload.company,
        role=payload.role
    )
    db.add(new_item)
    db.commit()
    db.refresh(new_item)
    return new_item.to_dict()

@app.delete("/api/attendees/{id}")
async def delete_attendee(id: int, db: Session = Depends(get_db)):
    item = db.query(Attendee).filter(Attendee.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Attendee not found")
    db.delete(item)
    db.commit()
    return {"success": True}


# --- Support Tickets REST CRUD ---

@app.get("/api/tickets")
async def list_tickets(db: Session = Depends(get_db)):
    items = db.query(SupportTicket).order_by(SupportTicket.id.desc()).all()
    return [i.to_dict() for i in items]

@app.put("/api/tickets/{id}/resolve")
async def resolve_ticket(id: int, db: Session = Depends(get_db)):
    item = db.query(SupportTicket).filter(SupportTicket.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Ticket not found")
    item.status = "Resolved"
    db.commit()
    return item.to_dict()

@app.delete("/api/tickets/{id}")
async def delete_ticket(id: int, db: Session = Depends(get_db)):
    item = db.query(SupportTicket).filter(SupportTicket.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Ticket not found")
    db.delete(item)
    db.commit()
    return {"success": True}


# --- Service Orders REST CRUD ---

@app.get("/api/orders")
async def list_orders(db: Session = Depends(get_db)):
    items = db.query(ServiceOrder).order_by(ServiceOrder.id.desc()).all()
    return [i.to_dict() for i in items]

@app.put("/api/orders/{id}/deliver")
async def deliver_order(id: int, db: Session = Depends(get_db)):
    item = db.query(ServiceOrder).filter(ServiceOrder.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Order not found")
    item.status = "Delivered"
    db.commit()
    return item.to_dict()

@app.delete("/api/orders/{id}")
async def delete_order(id: int, db: Session = Depends(get_db)):
    item = db.query(ServiceOrder).filter(ServiceOrder.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Order not found")
    db.delete(item)
    db.commit()
    return {"success": True}


# --- FAQs REST CRUD ---

@app.get("/api/faqs")
async def list_faqs(db: Session = Depends(get_db)):
    items = db.query(FAQ).all()
    return [i.to_dict() for i in items]

@app.post("/api/faqs")
async def create_faq(payload: FAQCreate, db: Session = Depends(get_db)):
    new_item = FAQ(question=payload.question, answer=payload.answer)
    db.add(new_item)
    db.commit()
    db.refresh(new_item)
    return new_item.to_dict()

@app.delete("/api/faqs/{id}")
async def delete_faq(id: int, db: Session = Depends(get_db)):
    item = db.query(FAQ).filter(FAQ.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="FAQ not found")
    db.delete(item)
    db.commit()
    return {"success": True}


# --- Schedule REST CRUD ---

@app.get("/api/schedule")
async def list_schedule(db: Session = Depends(get_db)):
    items = db.query(ScheduleItem).all()
    return [i.to_dict() for i in items]
