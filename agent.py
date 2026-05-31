import os
import json
import logging
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field
from google import genai
from google.genai import types
from google.genai.errors import APIError
from sqlalchemy.orm import Session
from database import Attendee, SupportTicket, ServiceOrder, ScheduleItem, FAQ, CallLog

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("VibeVoiceCX.Agent")

# Pydantic schema for structured Sentiment Analysis
class SentimentAnalysisResult(BaseModel):
    sentiment: str = Field(description="The user's emotional tone: 'Thrilled', 'Neutral', or 'Frustrated'")
    score: float = Field(description="Floating point score from 1.0 (angry/complaining) to 5.0 (delighted/ecstatic)")
    urgency: str = Field(description="Priority rating for organizers: 'Low', 'Medium', or 'High'")
    explanation: str = Field(description="A brief 1-sentence reason for this categorization")


class AgentResponse(BaseModel):
    """
    Standard container for coordinates between Backend Agents and Frontend UI.
    """
    response_text: str
    sentiment: str
    sentiment_score: float
    urgency: str
    action_taken: Optional[str] = None
    action_details: Optional[Dict[str, Any]] = None


# --- Tool Definitions (Database Operations) ---

def register_attendee(db: Session, name: str, email: str, company: Optional[str] = None, role: Optional[str] = None) -> Dict[str, Any]:
    """Registers an attendee in the SQLite database."""
    try:
        # Check if already registered
        existing = db.query(Attendee).filter(Attendee.email == email).first()
        if existing:
            return {
                "success": False,
                "message": f"Attendee {name} is already registered with email {email}.",
                "data": existing.to_dict()
            }
        
        new_attendee = Attendee(
            name=name,
            email=email,
            company=company,
            role=role
        )
        db.add(new_attendee)
        db.commit()
        db.refresh(new_attendee)
        logger.info(f"Registered attendee: {name} ({email})")
        return {
            "success": True,
            "message": f"Successfully registered attendee: {name}.",
            "data": new_attendee.to_dict()
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error registering attendee: {e}")
        return {"success": False, "message": f"Database registration failed: {str(e)}"}


def create_support_ticket(db: Session, description: str, priority: str = "Medium", location: str = "General") -> Dict[str, Any]:
    """Logs a support request or complaint in the database."""
    try:
        new_ticket = SupportTicket(
            description=description,
            priority=priority,
            location=location,
            status="Open"
        )
        db.add(new_ticket)
        db.commit()
        db.refresh(new_ticket)
        logger.info(f"Logged support ticket: {description} (Priority: {priority})")
        return {
            "success": True,
            "message": f"Logged support ticket #{new_ticket.id} with {priority} priority.",
            "data": new_ticket.to_dict()
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error creating ticket: {e}")
        return {"success": False, "message": f"Failed to log support ticket: {str(e)}"}


def order_service(db: Session, item_name: str, quantity: int = 1, location: str = "Seat") -> Dict[str, Any]:
    """Orders food/beverage or service request to the seat/table."""
    try:
        new_order = ServiceOrder(
            item_name=item_name,
            quantity=quantity,
            location=location,
            status="Pending"
        )
        db.add(new_order)
        db.commit()
        db.refresh(new_order)
        logger.info(f"Placed refreshment order: {quantity}x {item_name} to {location}")
        return {
            "success": True,
            "message": f"Successfully placed order for {quantity}x {item_name} to {location}.",
            "data": new_order.to_dict()
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error ordering service: {e}")
        return {"success": False, "message": f"Failed to place service order: {str(e)}"}


def query_event_schedule(db: Session, query: str) -> str:
    """Queries the events database for items matching the user's timeline question."""
    try:
        items = db.query(ScheduleItem).all()
        # Simple text matching as search filter
        matched = []
        for it in items:
            if query.lower() in it.topic.lower() or query.lower() in it.speaker.lower() or query.lower() in it.track.lower():
                matched.append(f"{it.time_slot}: '{it.topic}' by {it.speaker} ({it.track})")
        
        if not matched:
            # Fallback to returning next session or full schedule summary
            schedule_list = [f"{it.time_slot} - {it.topic} (by {it.speaker})" for it in items[:4]]
            return "No specific match found. Here is a summary of the next key events:\n" + "\n".join(schedule_list)
            
        return "Matches found in the schedule:\n" + "\n".join(matched)
    except Exception as e:
        logger.error(f"Error querying schedule: {e}")
        return "Apologies, I couldn't access the schedule database at this moment."


def query_faqs(db: Session, query: str) -> str:
    """Checks the database FAQ entries for relevant answers."""
    try:
        faqs = db.query(FAQ).all()
        for f in faqs:
            if query.lower() in f.question.lower() or query.lower() in f.answer.lower():
                return f"Match found in FAQ database:\nQ: {f.question}\nA: {f.answer}"
        return "No specific answer found in the FAQ directory. Please ask organizers at the swags stall."
    except Exception as e:
        logger.error(f"Error querying FAQs: {e}")
        return "Apologies, I couldn't search the FAQ database right now."


# --- Core AI Agent Workflow ---

class AgentOrchestrator:
    """
    Coordinates real-time NLP reasoning, tool calls, and commentary engines using Gemini.
    """
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY")
        self.client = None
        
        if self.api_key:
            try:
                self.client = genai.Client(api_key=self.api_key)
                logger.info("Successfully loaded Gemini GenAI Client.")
            except Exception as e:
                logger.error(f"Error initializing GenAI Client: {e}")

    def update_key(self, api_key: str):
        """Allows dynamic API key registration during runtime."""
        self.api_key = api_key
        try:
            self.client = genai.Client(api_key=api_key)
            logger.info("GenAI Client updated with new runtime API key.")
            return True
        except Exception as e:
            logger.error(f"Error updating API key: {e}")
            return False

    def analyze_sentiment_fallback(self, transcript: str) -> SentimentAnalysisResult:
        """Fallback sentiment analyzer when Gemini client is offline."""
        lower_txt = transcript.lower()
        if any(w in lower_txt for w in ["angry", "bad", "worst", "unhappy", "annoyed", "delay", "broken", "cold", "frustrated", "hate", "issue", "problem"]):
            return SentimentAnalysisResult(
                sentiment="Frustrated",
                score=1.5,
                urgency="High",
                explanation="Detected negative trigger words indicating annoyance or system issue."
            )
        elif any(w in lower_txt for w in ["great", "awesome", "perfect", "thrilled", "love", "amazing", "excite", "superb", "winning", "best"]):
            return SentimentAnalysisResult(
                sentiment="Thrilled",
                score=4.8,
                urgency="Low",
                explanation="Detected highly positive trigger words expressing excitement or praise."
            )
        return SentimentAnalysisResult(
            sentiment="Neutral",
            score=3.2,
            urgency="Medium",
            explanation="Balanced, descriptive inquiry without intense emotion indicators."
        )

    def run_agent_fallback(self, db: Session, transcript: str, mode: str) -> AgentResponse:
        """
        Fallback conversational response engine when Gemini client is offline.
        Uses rule-based processing for seamless offline hackathon demonstrations.
        """
        sentiment_res = self.analyze_sentiment_fallback(transcript)
        lower_txt = transcript.lower()
        
        response_text = ""
        action_taken = None
        action_details = None

        # Rule-based Tool Executions for Demonstration
        if "register" in lower_txt or "sign up" in lower_txt:
            # Try to parse name and email mock-style
            words = transcript.split()
            name = "Guest Developer"
            email = "developer@gdghyderabad.org"
            
            # Simple heuristic
            for idx, word in enumerate(words):
                if "@" in word:
                    email = word.strip(".,!?")
                if word.lower() == "name" and idx + 2 < len(words):
                    name = f"{words[idx+1]} {words[idx+2]}".strip(".,!?")
                elif word.lower() == "as" and idx + 1 < len(words):
                    name = words[idx+1].strip(".,!?")
            
            reg_res = register_attendee(db, name=name, email=email, company="APL Team", role="Hacker")
            action_taken = "register_attendee"
            action_details = reg_res
            response_text = reg_res["message"]
            
        elif "ticket" in lower_txt or "broken" in lower_txt or "issue" in lower_txt or "complaint" in lower_txt or "annoyed" in lower_txt:
            priority = "High" if sentiment_res.sentiment == "Frustrated" else "Medium"
            ticket_res = create_support_ticket(db, description=transcript, priority=priority, location="Arena Seat")
            action_taken = "create_support_ticket"
            action_details = ticket_res
            response_text = ticket_res["message"]
            
        elif "order" in lower_txt or "coffee" in lower_txt or "water" in lower_txt or "tea" in lower_txt:
            item = "Cold Coffee"
            if "water" in lower_txt:
                item = "Mineral Water"
            elif "tea" in lower_txt:
                item = "Masala Chai"
            
            order_res = order_service(db, item_name=item, quantity=1, location="Table A4")
            action_taken = "order_service"
            action_details = order_res
            response_text = order_res["message"]
            
        elif "schedule" in lower_txt or "event" in lower_txt or "time" in lower_txt or "session" in lower_txt:
            response_text = query_event_schedule(db, transcript)
            action_taken = "query_event_schedule"
            action_details = {"result": response_text}
            
        elif "wifi" in lower_txt or "password" in lower_txt or "dining" in lower_txt or "swag" in lower_txt:
            response_text = query_faqs(db, transcript)
            action_taken = "query_faqs"
            action_details = {"result": response_text}
            
        else:
            response_text = "Thank you for reaching out to VibeVoice! How can I help you today with APL registrations, support tickets, refreshments, or the event schedule?"

        # Adapt voice style to selected mode
        if mode == "commentary":
            commentary_prefix = f"[Commentator Harsha]: What a cracker of an entry! "
            if action_taken == "register_attendee":
                response_text = f"{commentary_prefix}We have a new player joining the squad! {response_text} Hits it deep into the crowd for six! Welcome to the APL tournament!"
            elif action_taken == "create_support_ticket":
                response_text = f"{commentary_prefix}Oh, that's a dangerous bouncer! An issue on the field! {response_text} The support staff is rushing out with the physio! We'll get this sorted in no time!"
            elif action_taken == "order_service":
                response_text = f"{commentary_prefix}The player calls for drinks! A refreshing decision! {response_text} The 12th man is running onto the field as we speak!"
            else:
                response_text = f"{commentary_prefix}That is dynamic play on the field! You queried: '{transcript}'. Let me tell you, that's top-class talent!"
        
        return AgentResponse(
            response_text=response_text,
            sentiment=sentiment_res.sentiment,
            sentiment_score=sentiment_res.score,
            urgency=sentiment_res.urgency,
            action_taken=action_taken,
            action_details=action_details
        )

    def process_voice_query(self, db: Session, transcript: str, mode: str = "concierge", model_name: str = "gemini-2.5-flash") -> AgentResponse:
        """
        Coordinates full Agentic process: Sentiment Analysis -> Conversational Tool calling -> Persistence.
        """
        logger.info(f"Processing Voice Query: '{transcript}' [Mode: {mode}, Model: {model_name}]")
        
        if not transcript.strip():
            return AgentResponse(
                response_text="I couldn't quite hear you. Please click the mic and try speaking again!",
                sentiment="Neutral",
                sentiment_score=3.0,
                urgency="Low"
            )

        # 1. Fallback if Gemini client is not initialized
        if not self.client:
            logger.warning("Gemini Client is offline (No API key). Running fallback rule-engine.")
            fallback_res = self.run_agent_fallback(db, transcript, mode)
            # Log the call interaction
            call_log = CallLog(
                transcript=transcript,
                response=fallback_res.response_text,
                sentiment=fallback_res.sentiment,
                sentiment_score=fallback_res.sentiment_score
            )
            db.add(call_log)
            db.commit()
            return fallback_res

        # 2. Live Agent Sequence (Gemini Online)
        try:
            # 2a. Run structured sentiment analysis
            logger.info("Executing structured sentiment analysis with Gemini...")
            sentiment_prompt = f"Analyze the sentiment, score, and urgency of the following voice-transcribed customer input: '{transcript}'"
            
            sentiment_response = self.client.models.generate_content(
                model=model_name,
                contents=sentiment_prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=SentimentAnalysisResult,
                    system_instruction="You are a real-time sentiment processor for a customer support dashboard. Respond strictly with JSON complying with the schema."
                )
            )
            
            sentiment_data = json.loads(sentiment_response.text)
            sentiment_score = sentiment_data.get("score", 3.0)
            sentiment_category = sentiment_data.get("sentiment", "Neutral")
            urgency_level = sentiment_data.get("urgency", "Medium")
            logger.info(f"Sentiment Analysis: {sentiment_category} ({sentiment_score}) - Urgency: {urgency_level}")

            # 2b. Run main conversational prompt with Tool definitions
            system_instruction = (
                "You are VibeVoice, a voice-first guest concierge for the GDG Agentic Premier League (APL) Hyderabad event. "
                "You have access to local databases through tools: register_attendee, create_support_ticket, order_service, "
                "query_event_schedule, and query_faqs. "
                "Keep your voice-synthesized response extremely short (max 2-3 sentences) so it sounds natural when spoken aloud. "
                "If the user wants to register, make sure to ask for their name and email if they didn't provide it."
            )
            if mode == "commentary":
                system_instruction = (
                    "You are Harsha, an extremely energetic IPL cricket commentator and voice concierge for the GDG Agentic Premier League (APL) in Hyderabad. "
                    "You MUST wrap every answer in dramatic, high-speed cricket terms (e.g. 'What a cracker!', 'Out of the stadium!', 'Clean bowled!'). "
                    "Use tools to register guests, order drinks, or log tickets. "
                    "Describe their action in cricket-speak. Keep the final response very punchy and short (max 3 sentences) for speech synthesis."
                )

            logger.info("Executing tool-calling query with Gemini...")
            
            # Setup Gemini tools
            gemini_tools = [
                types.Tool(
                    function_declarations=[
                        types.FunctionDeclaration(
                            name="register_attendee",
                            description="Registers a new guest for the APL hackathon in the database.",
                            parameters=types.Schema(
                                type=types.Type.OBJECT,
                                properties={
                                    "name": types.Schema(type=types.Type.STRING, description="Full name of the attendee"),
                                    "email": types.Schema(type=types.Type.STRING, description="Email address"),
                                    "company": types.Schema(type=types.Type.STRING, description="Company name (optional)"),
                                    "role": types.Schema(type=types.Type.STRING, description="Role e.g. Developer, Student, GDE (optional)")
                                },
                                required=["name", "email"]
                            )
                        ),
                        types.FunctionDeclaration(
                            name="create_support_ticket",
                            description="Files a technical support ticket or guest complaint in the database.",
                            parameters=types.Schema(
                                type=types.Type.OBJECT,
                                properties={
                                    "description": types.Schema(type=types.Type.STRING, description="Full details of the complaint"),
                                    "priority": types.Schema(type=types.Type.STRING, description="Priority rating: Low, Medium, High"),
                                    "location": types.Schema(type=types.Type.STRING, description="Location of guest e.g. Seat B12, Main Arena")
                                },
                                required=["description"]
                            )
                        ),
                        types.FunctionDeclaration(
                            name="order_service",
                            description="Orders drinks, refreshments, or physical items to the guest's seat location.",
                            parameters=types.Schema(
                                type=types.Type.OBJECT,
                                properties={
                                    "item_name": types.Schema(type=types.Type.STRING, description="Name of refreshment e.g. Cold Coffee, Water, Chai"),
                                    "quantity": types.Schema(type=types.Type.INTEGER, description="Count"),
                                    "location": types.Schema(type=types.Type.STRING, description="Seat or table identifier")
                                },
                                required=["item_name", "location"]
                            )
                        ),
                        types.FunctionDeclaration(
                            name="query_event_schedule",
                            description="Searches the event schedule tracks for time slots, topic, and speaker.",
                            parameters=types.Schema(
                                type=types.Type.OBJECT,
                                properties={
                                    "query": types.Schema(type=types.Type.STRING, description="Topic, time, or speaker keyword to search")
                                },
                                required=["query"]
                            )
                        ),
                        types.FunctionDeclaration(
                            name="query_faqs",
                            description="Queries the FAQ knowledge base for questions like wifi, lunch room, badging.",
                            parameters=types.Schema(
                                type=types.Type.OBJECT,
                                properties={
                                    "query": types.Schema(type=types.Type.STRING, description="FAQ keyword or question")
                                },
                                required=["query"]
                            )
                        )
                    ]
                )
            ]

            response = self.client.models.generate_content(
                model=model_name,
                contents=transcript,
                config=types.GenerateContentConfig(
                    tools=gemini_tools,
                    system_instruction=system_instruction
                )
            )

            response_text = ""
            action_taken = None
            action_details = None

            # Execute tool call if requested by Gemini
            if response.function_calls:
                call = response.function_calls[0]
                action_taken = call.name
                args = call.args
                logger.info(f"Gemini requested tool execution: {action_taken} with arguments: {args}")
                
                tool_output = None
                if action_taken == "register_attendee":
                    tool_output = register_attendee(
                        db, 
                        name=args.get("name"), 
                        email=args.get("email"), 
                        company=args.get("company"), 
                        role=args.get("role")
                    )
                    action_details = tool_output
                elif action_taken == "create_support_ticket":
                    priority = args.get("priority", "Medium")
                    if sentiment_category == "Frustrated":
                        priority = "High"
                    tool_output = create_support_ticket(
                        db, 
                        description=args.get("description"), 
                        priority=priority, 
                        location=args.get("location", "General")
                    )
                    action_details = tool_output
                elif action_taken == "order_service":
                    tool_output = order_service(
                        db, 
                        item_name=args.get("item_name"), 
                        quantity=args.get("quantity", 1), 
                        location=args.get("location")
                    )
                    action_details = tool_output
                elif action_taken == "query_event_schedule":
                    sched_res = query_event_schedule(db, args.get("query"))
                    tool_output = {"success": True, "result": sched_res}
                    action_details = tool_output
                elif action_taken == "query_faqs":
                    faq_res = query_faqs(db, args.get("query"))
                    tool_output = {"success": True, "result": faq_res}
                    action_details = tool_output

                # Feed the function execution result back into Gemini for final natural speech response
                logger.info("Feeding tool output back to Gemini...")
                followup_contents = [
                    types.Content(role="user", parts=[types.Part.from_text(text=transcript)]),
                    types.Content(role="model", parts=[types.Part.from_function_call(
                        name=call.name,
                        args=call.args,
                        id=call.id
                    )]),
                    types.Content(role="user", parts=[types.Part.from_function_response(
                        name=call.name,
                        response=tool_output,
                        id=call.id
                    )])
                ]
                
                final_response = self.client.models.generate_content(
                    model=model_name,
                    contents=followup_contents,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction
                    )
                )
                response_text = final_response.text
            else:
                response_text = response.text

            # Clean up formatting markup (e.g. asterisks) from speech output
            response_text = response_text.replace("*", "").replace("#", "").strip()

            # Record final Call interaction
            call_log = CallLog(
                transcript=transcript,
                response=response_text,
                sentiment=sentiment_category,
                sentiment_score=sentiment_score
            )
            db.add(call_log)
            db.commit()

            return AgentResponse(
                response_text=response_text,
                sentiment=sentiment_category,
                sentiment_score=sentiment_score,
                urgency=urgency_level,
                action_taken=action_taken,
                action_details=action_details
            )

        except APIError as api_err:
            logger.error(f"Gemini API Error: {api_err}. Falling back to rule engine...")
            return self.run_agent_fallback(db, transcript, mode)
        except Exception as e:
            logger.error(f"Error in Gemini execution flow: {e}. Falling back to rule engine...")
            return self.run_agent_fallback(db, transcript, mode)
