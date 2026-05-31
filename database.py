import logging
from datetime import datetime
from typing import Generator
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime
from sqlalchemy.orm import declarative_base, sessionmaker, Session

# Configure professional logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("VibeVoiceCX.Database")

# SQLite Database path inside workspace
DATABASE_URL = "sqlite:///./apl_cx.db"

# Create database engine
engine = create_engine(
    DATABASE_URL, 
    connect_args={"check_same_thread": False}  # Safe for SQLite multithreading in FastAPI
)

# Create session maker
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Declare Declarative Base
Base = declarative_base()

# --- Database Models ---

class Attendee(Base):
    """
    Tracks registered event attendees for the Agentic Premier League.
    """
    __tablename__ = "attendees"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    company = Column(String, nullable=True)
    role = Column(String, nullable=True)
    registered_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "company": self.company or "N/A",
            "role": self.role or "N/A",
            "registered_at": self.registered_at.isoformat()
        }


class SupportTicket(Base):
    """
    Tracks support logs, technical issues, or complaints submitted by attendees.
    """
    __tablename__ = "support_tickets"

    id = Column(Integer, primary_key=True, index=True)
    description = Column(String, nullable=False)
    priority = Column(String, default="Medium")  # Low, Medium, High
    status = Column(String, default="Open")      # Open, In Progress, Resolved
    location = Column(String, nullable=True)      # e.g., "Seat B12" or "Main Hall"
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "description": self.description,
            "priority": self.priority,
            "status": self.status,
            "location": self.location or "General",
            "created_at": self.created_at.isoformat()
        }


class ServiceOrder(Base):
    """
    Allows guest to order refreshments or services directly via voice commands.
    """
    __tablename__ = "service_orders"

    id = Column(Integer, primary_key=True, index=True)
    item_name = Column(String, nullable=False)
    quantity = Column(Integer, default=1)
    location = Column(String, nullable=False)    # e.g. "Table 4" or "Seat A3"
    status = Column(String, default="Pending")    # Pending, In Progress, Delivered
    ordered_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "item_name": self.item_name,
            "quantity": self.quantity,
            "location": self.location,
            "status": self.status,
            "ordered_at": self.ordered_at.isoformat()
        }


class ScheduleItem(Base):
    """
    Stores the official schedule tracks for the Agentic Premier League event.
    """
    __tablename__ = "schedule"

    id = Column(Integer, primary_key=True, index=True)
    time_slot = Column(String, nullable=False)
    topic = Column(String, nullable=False)
    speaker = Column(String, nullable=False)
    track = Column(String, default="Main Stage")

    def to_dict(self):
        return {
            "id": self.id,
            "time_slot": self.time_slot,
            "topic": self.topic,
            "speaker": self.speaker,
            "track": self.track
        }


class FAQ(Base):
    """
    Dynamic FAQs database supporting customizable knowledge base.
    """
    __tablename__ = "faqs"

    id = Column(Integer, primary_key=True, index=True)
    question = Column(String, unique=True, nullable=False)
    answer = Column(String, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "question": self.question,
            "answer": self.answer
        }


class CallLog(Base):
    """
    Persists call transcripts, AI agent replies, and live sentiment details.
    """
    __tablename__ = "call_logs"

    id = Column(Integer, primary_key=True, index=True)
    transcript = Column(String, nullable=False)
    response = Column(String, nullable=False)
    sentiment = Column(String, default="Neutral")
    sentiment_score = Column(Float, default=3.0)  # Scale 1.0 (Very Bad) to 5.0 (Very Happy)
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "transcript": self.transcript,
            "response": self.response,
            "sentiment": self.sentiment,
            "sentiment_score": self.sentiment_score,
            "created_at": self.created_at.isoformat()
        }


# --- Database Initialisation & Seeding ---

def init_db():
    """Creates all database tables."""
    logger.info("Initializing SQLite database tables...")
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables initialized successfully.")

def seed_db():
    """Seeds default APL Event details, FAQs, and structures on initial run."""
    db: Session = SessionLocal()
    try:
        # Check if schedule is already seeded
        if db.query(ScheduleItem).first() is None:
            logger.info("Seeding default Agentic Premier League Hyderabad schedule...")
            schedule_data = [
                ScheduleItem(time_slot="10:00 AM - 10:30 AM", topic="Keynote: Rise of Autonomous Agents", speaker="Google Developer Group Organizers", track="Main Stage"),
                ScheduleItem(time_slot="10:30 AM - 11:30 AM", topic="Deep Dive: Gemini 2.5 Flash & Live Tool Integration", speaker="Google AI Developer Advocate", track="Technical Track"),
                ScheduleItem(time_slot="11:30 AM - 01:00 PM", topic="APL Vibe-Coding Tournament - Round 1", speaker="All Tech Teams", track="Arena"),
                ScheduleItem(time_slot="01:00 PM - 02:00 PM", topic="Lunch & GDG Networking Power Hour", speaker="Catering & Networking Team", track="Dining Hall"),
                ScheduleItem(time_slot="02:00 PM - 04:00 PM", topic="APL Vibe-Coding Finals & Judging Session", speaker="Finalist Teams & Judges", track="Arena"),
                ScheduleItem(time_slot="04:00 PM - 05:00 PM", topic="Awards & Closing Ceremony", speaker="Google Cloud Leadership Team", track="Main Stage"),
                ScheduleItem(time_slot="05:30 PM Onwards", topic="APL Cricket Watch Party - IPL screening", speaker="Cricket Fans & Techies", track="Lounge")
            ]
            db.bulk_save_objects(schedule_data)
            db.commit()
            logger.info("Schedule seeded successfully.")

        # Check if FAQs are already seeded
        if db.query(FAQ).first() is None:
            logger.info("Seeding default event FAQs...")
            faq_data = [
                FAQ(question="What is the wifi details?", answer="Connect to 'ThePark_Guest' wifi. Password is 'GDGAgentic2026'."),
                FAQ(question="Where is the dining area located?", answer="The dining hall is located on the 2nd floor, adjacent to the Grand Arena corridor."),
                FAQ(question="How do I submit my hackathon project?", answer="You can submit your code repository on the official APL DevPortal. Link is on your badge QR code."),
                FAQ(question="Who are the judges for the event?", answer="The panel includes distinguished Google Developer Experts (GDEs), Google Cloud engineering leads, and seasoned tech entrepreneurs in Hyderabad."),
                FAQ(question="Where can I get GDG swag?", answer="Swag stalls are located right near the entrance reception. Keep your badge handy for scanning!")
            ]
            db.bulk_save_objects(faq_data)
            db.commit()
            logger.info("FAQs seeded successfully.")
            
    except Exception as e:
        db.rollback()
        logger.error(f"Error seeding database: {e}")
    finally:
        db.close()


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency to yield local database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
