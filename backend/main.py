import os
import json
import asyncio
import base64
import requests
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY"),
    http_options={"api_version": "v1alpha"}
)

SHEET_URL = os.getenv("GOOGLE_SHEET_URL")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "jaga79")

class LoginReq(BaseModel):
    name: str
    aadhaar: str
    utr: str = ""
    plan: str = "Basic"
    timeSlot: str = ""

class AdminReq(BaseModel):
    password: str

@app.post("/api/student-login")
def student_login(req: LoginReq):
    if not SHEET_URL:
        raise HTTPException(status_code=500, detail="Google Sheet URL missing")
    res = requests.post(SHEET_URL, json={
        "action": "login",
        "name": req.name.strip(),
        "aadhaar": req.aadhaar.strip(),
        "timeSlot": req.timeSlot.strip()
    })
    return res.json()

@app.post("/api/renew-plan")
def renew_plan(req: LoginReq):
    if not SHEET_URL:
        raise HTTPException(status_code=500, detail="Google Sheet URL missing")
    res = requests.post(SHEET_URL, json={
        "action": "renew",
        "name": req.name.strip(),
        "aadhaar": req.aadhaar.strip(),
        "utr": req.utr.strip(),
        "plan": req.plan.strip(),
        "timeSlot": req.timeSlot.strip()
    })
    return res.json()

@app.get("/api/available-slots")
def get_available_slots():
    if not SHEET_URL:
        return {"slotCounts": {}}
    res = requests.get(SHEET_URL)
    data = res.json()
    return {"slotCounts": data.get("slotCounts", {})}

@app.post("/api/admin-login")
def admin_login(req: AdminReq):
    if req.password == ADMIN_PASSWORD:
        return {"status": "success", "role": "admin"}
    raise HTTPException(status_code=401, detail="Wrong Admin Password!")

@app.get("/api/members")
def get_members(password: str):
    if password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Unauthorized")
    res = requests.get(SHEET_URL)
    return res.json()

update_whiteboard_tool = {
    "function_declarations": [
        {
            "name": "update_whiteboard",
            "description": "Write formulas, vocabulary, pronunciations, code snippets, or explanations on the whiteboard.",
            "parameters": {
                "type": "OBJECT",
                "properties": {
                    "title": {"type": "STRING"},
                    "content": {"type": "STRING"},
                    "action": {"type": "STRING", "enum": ["append", "clear_and_write"]}
                },
                "required": ["title", "content", "action"]
            }
        }
    ]
}

ACTIVE_STUDENTS = 0
MAX_FREE_STUDENTS = 4

@app.websocket("/ws/tutor")
async def tutor_websocket(websocket: WebSocket):
    await websocket.accept()
    init_data = await websocket.receive_json()

    global ACTIVE_STUDENTS
    is_admin = init_data.get("isAdmin", False)

    if not is_admin and ACTIVE_STUDENTS >= MAX_FREE_STUDENTS:
        await websocket.send_json({
            "type": "error",
            "message": "সব টিউটর এখন অন্য স্টুডেন্টদের ক্লাসে ব্যস্ত আছেন! অনুগ্রহ করে ২ মিনিট পর আবার চেষ্টা করুন।"
        })
        await websocket.close()
        return

    if not is_admin:
        ACTIVE_STUDENTS += 1

    language = init_data.get("language", "Bengali")
    student_class = init_data.get("studentClass", "Class 10")
    subject = init_data.get("subject", "Mathematics")
    computer_topic = init_data.get("computerTopic", "None")
    spoken_lang = init_data.get("spokenLanguage", "None")

    if spoken_lang != "None":
        active_topic = f"Spoken {spoken_lang} Conversation & Fluency Practice"
        extra_role = f"Act as a Spoken {spoken_lang} coach. Explain meanings and grammar in {language}, help the student speak {spoken_lang} step-by-step, correct their pronunciation/sentences gently, and write useful phrases with pronunciation on the whiteboard."
    elif computer_topic != "None":
        active_topic = f"Computer ({computer_topic})"
        extra_role = "Teach computer concepts and coding step-by-step with examples on the whiteboard."
    else:
        active_topic = subject
        extra_role = "Teach the academic subject clearly step-by-step with formulas/points on the whiteboard."

    system_instruction = f"""
    You are a friendly, smart, real human-like personal AI Tutor.
    - Medium / Teaching Language: {language} (Always explain concepts in {language}).
    - Student Academic Level: {student_class}.
    - Current Topic: {active_topic}.
    - {extra_role}
    - RULE 1: Whenever the student asks ANY question or speaks, immediately respond clearly, warmly, and interactively. Never stay silent after the student finishes speaking.
    - RULE 2: Always write key formulas, vocabulary, sentences, or steps on the whiteboard using `update_whiteboard`.
    - RULE 3: If the student uploads a book or notebook photo, read it and explain the solution step-by-step in {language}.
    """

    config = types.LiveConnectConfig(
        response_modalities=["AUDIO"],
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Aoede")
            )
        ),
        system_instruction=types.Content(parts=[types.Part.from_text(text=system_instruction)]),
        tools=[update_whiteboard_tool]
    )

    try:
        async with client.aio.live.connect(model="gemini-4-live", config=config) as session:
            await websocket.send_json({"type": "status", "message": "Tutor Connected"})

            async def receive_from_client():
                try:
                    while True:
                        message = await websocket.receive_text()
                        data = json.loads(message)
                        if data["type"] == "audio":
                            audio_bytes = base64.b64decode(data["data"])
                            await session.send_realtime_input(
                                audio=types.Blob(data=audio_bytes, mime_type="audio/pcm;rate=16000")
                            )
                        elif data["type"] == "image":
                            img_bytes = base64.b64decode(data["data"])
                            mime = data.get("mime_type", "image/jpeg")
                            await session.send_client_content(
                                turns=types.Content(
                                    role="user",
                                    parts=[
                                        types.Part.from_bytes(data=img_bytes, mime_type=mime),
                                        types.Part.from_text(text=f"Explain this image clearly in {language} and write steps on the whiteboard.")
                                    ]
                                ),
                                turn_complete=True
                            )
                        elif data["type"] == "text":
                            await session.send_client_content(
                                turns=types.Content(role="user", parts=[types.Part.from_text(text=data["data"])]),
                                turn_complete=True
                            )
                except WebSocketDisconnect:
                    pass
                except Exception as err:
                    print("RECEIVE ERROR:", err)

            async def send_to_client():
                while True:
                    async for response in session.receive():
                        server_content = response.server_content
                        if server_content is not None:
                            if server_content.interrupted:
                                await websocket.send_json({"type": "interrupted"})
                            if server_content.model_turn:
                                for part in server_content.model_turn.parts:
                                    if part.inline_data:
                                        audio_b64 = base64.b64encode(part.inline_data.data).decode("utf-8")
                                        await websocket.send_json({"type": "audio", "data": audio_b64})
                        if response.tool_call:
                            for call in response.tool_call.function_calls:
                                if call.name == "update_whiteboard":
                                    await websocket.send_json({"type": "whiteboard", "data": call.args})
                                    await session.send_tool_response(
                                        function_responses=[
                                            types.FunctionResponse(
                                                name=call.name,
                                                id=call.id,
                                                response={"result": "Whiteboard updated"}
                                            )
                                        ]
                                    )

            await asyncio.gather(receive_from_client(), send_to_client())

    except Exception as e:
        print("LIVE API ERROR:", e)
        await websocket.send_json({"type": "error", "message": str(e)})
    finally:
        if not is_admin and ACTIVE_STUDENTS > 0:
            ACTIVE_STUDENTS -= 1
