import os
import sqlite3
import secrets
from collections import defaultdict
from google import genai
from google.genai import types

GEMINI_CLIENT = genai.Client(api_key=os.environ.get("GEMINI_API_KEY", ""))

FALLBACK_MODELS = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash"
]

user_chat_histories = defaultdict(list)
MAX_HISTORY = 14

COACH_SYSTEM_PROMPT = """你是一位精通「陸軍棋（軍棋）戰術博弈」的台灣頂級戰略參謀長。
【陸軍棋核心規則】：
• 階級：司令(9) > 軍長(8) > 師長(7) > 旅長(6) > 團長(5) > 營長(4) > 連長(3) > 排長(2) > 工兵(1)。
• 鐵路機動：在銀色鐵路線上，一般棋子可直線無阻礙奔襲任意格數；「工兵(1)」更可在鐵路網上自由轉彎繞後！
• 特殊棋子：只有工兵能挖除「地雷」；「炸彈」與任何敵子相撞皆同歸於盡；「行營」為無敵安全區；奪取對方「軍旗」或消滅所有可動棋子獲勝。
【輸出規範】：
根據指揮官提供的盤面狀態，用 3 句極具臨場感與戰略深度的台灣繁體中文給出「下一步最佳戰術建議」（例如利用鐵路側翼包抄、保護工兵排雷、用炸彈兌換敵方司令），語氣沉穩霸氣。"""

def init_war_db():
    conn = sqlite3.connect("war_vip.db")
    conn.execute("CREATE TABLE IF NOT EXISTS vip_codes (code TEXT PRIMARY KEY, tier TEXT NOT NULL, used INTEGER DEFAULT 0)")
    conn.execute("INSERT OR IGNORE INTO vip_codes (code, tier, used) VALUES ('WAR2026VIP', '豪華黑金VIP終身版', 0)")
    conn.commit()
    conn.close()

init_war_db()

def verify_vip_pass(code_str: str) -> dict:
    code = code_str.strip().upper()
    conn = sqlite3.connect("war_vip.db")
    c = conn.cursor()
    row = c.execute("SELECT tier, used FROM vip_codes WHERE code = ?", (code,)).fetchone()
    if not row:
        conn.close()
        return {"valid": False, "msg": "無效的通行證序號，請確認是否輸入正確！"}
    if code != "WAR2026VIP" and row[1] >= 1:
        conn.close()
        return {"valid": False, "msg": "此組序號已被啟用過囉！"}
    c.execute("UPDATE vip_codes SET used = used + 1 WHERE code = ?", (code,))
    conn.commit()
    conn.close()
    return {"valid": True, "tier": row[0], "msg": f"恭喜啟用【{row[0]}】！已解鎖黑金3D皮膚、天眼偵察與無限悔棋權限！"}

def create_war_vip(tier: str = "豪華黑金VIP版") -> str:
    new_code = "WAR-" + secrets.token_hex(3).upper()
    conn = sqlite3.connect("war_vip.db")
    conn.execute("INSERT INTO vip_codes (code, tier, used) VALUES (?, ?, 0)", (new_code, tier))
    conn.commit()
    conn.close()
    return new_code

def ask_tactical_coach(board_summary: str, question: str = "請分析當前戰局並給我下一步戰術建議！") -> str:
    prompt = f"【當前 3D 戰場盤面狀態】：\n{board_summary}\n\n【指揮官提問】：{question}"
    for m in FALLBACK_MODELS:
        try:
            res = GEMINI_CLIENT.models.generate_content(
                model=m,
                contents=prompt,
                config=types.GenerateContentConfig(system_instruction=COACH_SYSTEM_PROMPT, temperature=0.7)
            )
            if res.text:
                return res.text.strip()
        except Exception:
            continue
    return "通訊受到戰場干擾，建議優先搶占「鐵路樞紐」與「行營安全區」，保護工兵向敵方大本營推進！🎖️"

def chat_coach_line(user_id: str, text: str) -> str:
    hist = user_chat_histories[user_id]
    hist.append({"role": "user", "content": text})
    if len(hist) > MAX_HISTORY:
        hist = hist[-MAX_HISTORY:]
        user_chat_histories[user_id] = hist
    contents = [types.Content(role=("user" if h["role"] == "user" else "model"), parts=[types.Part.from_text(text=h["content"])]) for h in hist]
    for m in FALLBACK_MODELS:
        try:
            res = GEMINI_CLIENT.models.generate_content(
                model=m, contents=contents,
                config=types.GenerateContentConfig(system_instruction=COACH_SYSTEM_PROMPT, temperature=0.75)
            )
            if res.text:
                reply = res.text.strip()
                user_chat_histories[user_id].append({"role": "assistant", "content": reply})
                return reply
        except Exception:
            continue
    return "指揮官，隨時點選下方按鈕進入 3D 戰術陸軍棋豪華版戰場！🎖️"

