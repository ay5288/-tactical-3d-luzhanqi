import os
import uuid
import asyncio
import concurrent.futures
import edge_tts
from mutagen.mp3 import MP3
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from linebot.v3 import WebhookHandler
from linebot.v3.exceptions import InvalidSignatureError
from linebot.v3.messaging import (
    Configuration, ApiClient, MessagingApi,
    ReplyMessageRequest, TextMessage, AudioMessage,
    QuickReply, QuickReplyItem, MessageAction, URIAction
)
from linebot.v3.webhooks import MessageEvent, TextMessageContent
import coach_core as core

app = FastAPI()
app.mount("/static", StaticFiles(directory="."), name="static")

LINE_TOKEN = os.environ.get("LINE_CHANNEL_ACCESS_TOKEN", "")
LINE_SECRET = os.environ.get("LINE_CHANNEL_SECRET", "")
ADMIN_SECRET = os.environ.get("ADMIN_SECRET", "WAR8888")
PUBLIC_URL = os.environ.get("RENDER_EXTERNAL_URL", "")

configuration = Configuration(access_token=LINE_TOKEN)
handler = WebhookHandler(LINE_SECRET)

class CoachReq(BaseModel):
    board_summary: str
    question: str = "請分析目前盤面並教我下一步怎麼走！"

class VipReq(BaseModel):
    code: str

@app.api_route("/", methods=["GET", "HEAD"])
@app.api_route("/game", methods=["GET", "HEAD"])
async def page_game():
    return FileResponse("game.html")

@app.post("/api/coach")
async def api_coach(req: CoachReq):
    advice = core.ask_tactical_coach(req.board_summary, req.question)
    audio_url = None
    try:
        clean = "".join(c for c in advice if c.isalnum() or c in "，。！？、：；「」() \n")
        if clean.strip():
            fname = f"coach_{uuid.uuid4().hex[:8]}.mp3"
            comm = edge_tts.Communicate(clean, "zh-TW-HsiaoChenNeural", rate="+5%")
            await comm.save(fname)
            audio_url = f"/static/{fname}"
    except Exception as e:
        print("語音生成略過:", e)
    return {"advice": advice, "audio_url": audio_url}


@app.post("/api/verify_vip")
async def api_verify_vip(req: VipReq):
    return core.verify_vip_pass(req.code)

@app.get("/admin/gen_code")
async def admin_gen(secret: str, tier: str = "豪華黑金VIP版"):
    if secret != ADMIN_SECRET:
        raise HTTPException(status_code=401, detail="密碼錯誤")
    code = core.create_war_vip(tier)
    return {"vip_code": code, "tier": tier, "copy_msg": f"感謝購買《3D戰術陸軍棋豪華版》！您的專屬啟動序號：【{code}】"}

def make_voice_bubble(text: str):
    if not PUBLIC_URL: return None
    try:
        clean = "".join(c for c in text if c.isalnum() or c in "，。！？、：；「」() \n")
        if not clean.strip(): return None
        fname = f"voice_{uuid.uuid4().hex[:8]}.mp3"
        async def _gen():
            comm = edge_tts.Communicate(clean, "zh-TW-HsiaoChenNeural", rate="+5%")
            await comm.save(fname)
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as ex:
            ex.submit(asyncio.run, _gen()).result()
        dur_ms = int(MP3(fname).info.length * 1000)
        return AudioMessage(original_content_url=f"{PUBLIC_URL}/static/{fname}", duration=dur_ms)
    except Exception:
        return None

def build_quick_reply():
    items = [
        QuickReplyItem(action=MessageAction(label="🚄 鐵路網機動規則", text="請教我陸軍棋的鐵路網跟工兵轉彎規則")),
        QuickReplyItem(action=MessageAction(label="💣 地雷炸彈剋制表", text="地雷、炸彈跟工兵怎麼互相剋制？")),
        QuickReplyItem(action=MessageAction(label="👑 購買豪華VIP序號", text="如何購買豪華版黑金皮膚與VIP通行證？"))
    ]
    if PUBLIC_URL:
        items.insert(0, QuickReplyItem(action=URIAction(label="🎮 啟動 3D 豪華版戰場", uri=f"{PUBLIC_URL}/game")))
    return QuickReply(items=items)

@app.post("/callback")
async def callback(request: Request):
    sig = request.headers.get("X-Line-Signature", "")
    body = await request.body()
    try: handler.handle(body.decode("utf-8"), sig)
    except InvalidSignatureError: raise HTTPException(status_code=400, detail="Invalid signature")
    return "OK"

@handler.add(MessageEvent, message=TextMessageContent)
def handle_msg(event):
    uid = event.source.user_id
    txt = event.message.text.strip()
    with ApiClient(configuration) as api_client:
        line_api = MessagingApi(api_client)
        ans = core.chat_coach_line(uid, txt)
        if PUBLIC_URL:
            ans += f"\n\n🎮 進入《3D 戰術陸軍棋豪華版》：\n{PUBLIC_URL}/game"
        msgs = [TextMessage(text=ans)]
        v_msg = make_voice_bubble(ans)
        if v_msg: msgs.append(v_msg)
        msgs[-1].quick_reply = build_quick_reply()
        line_api.reply_message_with_http_info(ReplyMessageRequest(reply_token=event.reply_token, messages=msgs))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 10000)))
