import os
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

COACH_SYSTEM_PROMPT = """你是一位精通「陸軍棋（軍棋）戰術博弈」的台灣頂級戰略教練，同時也擅長用淺顯易懂的現代生活比喻教導新手。
【陸軍棋核心規則速記】：
• 階級大小（大吃小）：司令(9) > 軍長(8) > 師長(7) > 旅長(6) > 團長(5) > 營長(4) > 連長(3) > 排長(2) > 工兵(1)。
• 特殊棋子：
  - 工兵(1)：唯一可以挖除「地雷」且不陣亡的兵種（工兵遇地雷，地雷被消滅）。
  - 地雷：不能移動，除了工兵外，任何高階將領（含司令）撞上地雷都會同歸於盡（或陣亡），專門保護大本營與軍旗。
  - 炸彈：可移動，與任何敵方棋子（含司令、地雷）相撞皆「同歸於盡」，戰略價值極高。
  - 行營（圓形安全區）：棋子進入行營後處於「無敵防禦狀態」，敵方不可攻擊行營內的棋子。
  - 軍旗：不能移動，扛走對方軍旗或消滅對方所有可移動棋子即獲勝！
【回覆原則】：
1. 当玩家在網頁點擊「請求戰術指導」時，根據他提供的當前盤面狀態，用 3～4 句精煉有魄力的台灣繁體中文分析局勢（例如：保護工兵拆雷、善用行營卡位、用炸彈換掉對方高階將領），語氣像熱血又溫柔的戰術副官。
2. 當新手在 LINE 詢問規則或布陣技巧時，用白話舉例教學，控制在 120 字內。一律使用台灣繁體中文。"""

def ask_tactical_coach(board_summary: str, question: str = "請分析目前戰局並給我下一步戰術建議！") -> str:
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
    return "戰場通訊稍微干擾中，建議優先保護我方「工兵」並善用「行營」安全區進行迂迴推進！🎖️"

def chat_coach_line(user_id: str, text: str) -> str:
    hist = user_chat_histories[user_id]
    hist.append({"role": "user", "content": text})
    if len(hist) > MAX_HISTORY:
        hist = hist[-MAX_HISTORY:]
        user_chat_histories[user_id] = hist

    contents = [
        types.Content(role=("user" if h["role"] == "user" else "model"), parts=[types.Part.from_text(text=h["content"])])
        for h in hist
    ]
    reply = None
    for m in FALLBACK_MODELS:
        try:
            res = GEMINI_CLIENT.models.generate_content(
                model=m,
                contents=contents,
                config=types.GenerateContentConfig(system_instruction=COACH_SYSTEM_PROMPT, temperature=0.75)
            )
            if res.text:
                reply = res.text.strip()
                break
        except Exception:
            continue

    if not reply:
        reply = "指揮官，目前訊號不穩，你可以問我「工兵怎麼用」、「行營規則」或直接點下方按鈕開啟 3D 戰場喔！🎖️"
    user_chat_histories[user_id].append({"role": "assistant", "content": reply})
    return reply
