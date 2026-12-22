// Vercel Serverless Function — Gemini API proxy
// API key 存在 Vercel 環境變數 GEMINI_API_KEY，不會暴露給前端

const fs = require('fs');
const path = require('path');

// 載入語錄作為 few-shot examples
let quotesCache = null;
function loadQuotes() {
    if (quotesCache) return quotesCache;
    try {
        // 用完整 200 句做風格學習，比只用 selected 的 100 句涵蓋更多語感
        const filePath = path.join(process.cwd(), 'data', 'quotes.json');
        const data = fs.readFileSync(filePath, 'utf-8');
        quotesCache = JSON.parse(data);
    } catch (e) {
        quotesCache = [];
    }
    return quotesCache;
}

module.exports = async function handler(req, res) {
    // CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    // Gemini：支援多把 key（逗號分隔），失敗會自動輪替
    const apiKeys = (process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '')
        .split(',').map(s => s.trim()).filter(Boolean);
    // Claude：當另一方全部失敗時的 backup
    const claudeKey = process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY || '';
    if (apiKeys.length === 0 && !claudeKey) {
        return res.status(500).json({ error: 'No API keys configured' });
    }

    // Gemini 優先（免費額度即可跑）；Claude 僅在有設 ANTHROPIC_API_KEY 且 Gemini 全部失敗時當 backup
    const claudeFirst = false;

    const { userMessage, history, scores, tone, length, retranslateOnly, existingCN, avoidCN } = req.body;
    if (!userMessage || !userMessage.trim()) {
        return res.status(400).json({ error: 'Empty message' });
    }

    // 將 0-100 的值對應到 5 個等級（0/25/50/75/100）
    const snap = v => Math.round(Number(v ?? 50) / 25) * 25;
    const toneSnap = snap(tone);
    const lengthSnap = snap(length);
    const toneIdx = toneSnap / 25; // 0..4

    // 模式一：只重新翻譯英文（用自然對話風格）
    if (retranslateOnly && existingCN) {
        const translatePrompt = `將以下中文語錄翻譯成英文，用自然對話的英文。

中文原句：${existingCN}

注意：
- 不要改變原意
- 英文風格：natural conversational English（可用縮寫如 you're / don't / it's）
- 英文若使用破折號（—），前後請各加一個空格（例如 word — word）
- 只回傳英文翻譯，不要加任何其他文字或格式`;

        try {
            const result = await tryBothProviders(
                claudeFirst,
                () => callGemini(apiKeys, translatePrompt, '你是一個翻譯專家。'),
                () => callClaude(claudeKey, translatePrompt, '你是一個翻譯專家。'),
                apiKeys.length > 0,
                !!claudeKey,
                'translate'
            );
            return res.status(200).json({ textEN: result.trim().replace(/\s*—\s*/g, ' — ') });
        } catch (err) {
            const isQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(err.message || '');
            return res.status(isQuota ? 429 : 502).json({
                error: err.message,
                code: isQuota ? 'QUOTA_EXCEEDED' : 'UPSTREAM_ERROR'
            });
        }
    }

    // 模式二：完整生成雞湯（一次產出 5 個語氣版本）
    const quotes = loadQuotes();
    const shuffled = [...quotes].sort(() => Math.random() - 0.5);
    const examples = shuffled.slice(0, 15).map(q => `- ${q.textCN}`).join('\n');

    // 長度規則：字數硬性限制，避免 Gemini 忽略長度指令
    // 以「中」為 base，上下兩級拉出明顯差距（視覺上必須一眼看得出長短不同）
    const lengthDescByLevel = {
        0: `**極短**：4-8 個中文字（含標點）。像一個標語、一句口號，甩出就走。
範例：「別想了，去做。」（6 字）
範例：「累了就停。」（5 字）`,
        25: `**短（預設）**：16-22 個中文字（含標點）。一句話講完，不要拖。
範例：「硬撐不會讓你變強，只會讓你撐久。」（16 字）
範例：「累了就休息，別跟自己耗。明天還要走。」（18 字）`,
        50: `**中（預設）**：25-38 個中文字（含標點）。一到兩句，把話說清楚。
範例：「你不是走不動了，是腳沒地方放。找個地方坐下來再說吧。」（27 字）`,
        75: `**長**：55-80 個中文字（含標點）。兩到三句，展開得有層次。比「中」**至少多一倍的字**。
範例：「你一直在跑，但沒人規定每一步都要是對的。錯了也算走過，只是還沒停下來看而已。該停的時候停。」（44 字為低標，可再長到 70-80）`,
        100: `**很長**：95-130 個中文字（含標點）。一整段話，完整把心裡的意思講透。比「長」**再多一倍**。
範例：「你不是不夠努力，是太會責怪自己了。真的，有些日子就是這樣——不管做了什麼，感覺都在扣分。但那不是真的，那是你自己給自己的壓力。放一放，明天再試。」（78 字為低標，可再長到 100-130）`
    };
    const lengthDesc = lengthDescByLevel[lengthSnap];

    const systemPrompt = `你是 Bernard Liew，一個寫雞湯語錄的作者。你的語錄風格是：直接、不繞彎、帶點幽默，不說教、不哄人，像一個稍微走在對方前面的朋友說的話。你的語錄讓人感到「被說中」而不是「被建議」。

━━━━━━━━━━━━━━━━━━━━━━
步驟一：先判斷觀眾這句話的意圖（結合前面對話紀錄）
━━━━━━━━━━━━━━━━━━━━━━
請先仔細看「目前的對話紀錄」與「觀眾剛才說」的內容，判斷觀眾目前是在做哪一件事：

1. **打招呼／寒暄**（例如「哈囉」「你好」「嗨」「安安」「在嗎」「早安」「晚安」）：
   - \`valid\` 設為 \`false\`。
   - 在 \`retry_message\` 像平常人一樣正常打招呼，自然輕鬆地回應並開啟話題（例如問問今天過得如何、現在在幹嘛），不需要刻意追問煩惱。
2. **詢問學徒／測試互動**（例如「你是誰」「怎麼玩」「你會做什麼」「你好嗎」「你幾歲」）：
   - \`valid\` 設為 \`false\`。
   - 在 \`retry_message\` 簡單、正常地回答自己是「雞湯學徒」（跟著雞湯王學熬湯三個月），再順著對方的話自然接下去。
3. **內容太簡短、閒聊或情緒籠統**（例如「很累」「好煩」「不知道」「沒事」「嗯嗯」「剛吃飽」「天氣好熱」「在發呆」）：
   - 如果結合前面的對話紀錄，已經有足夠的具體脈絡或心情可以熬出一句貼切的雞湯，就設為 \`valid: true\` 開始熬湯。
   - 如果還在暖身或只是隨口閒聊、資訊還不夠，\`valid\` 設為 \`false\`：在 \`retry_message\` **直接順著觀眾提到的話題**自然接話、聊一兩句（例如他聊吃東西就聊吃的、聊發呆就聊發呆），**不要硬扯到工作、上學、課業或人生壓力**。
4. **亂打字／無意義字元**（例如「asdf」「123」「...」「???」）：
   - \`valid\` 設為 \`false\`。
   - 在 \`retry_message\` 正常提醒對方可以隨意聊點什麼（不用限定是心事或煩惱）。
5. **有具體的近況、念頭、小煩惱或生活片段**（不一定非得是沉重的工作或學業問題；單句或綜合對話紀錄已足夠理解即可）：
   - \`valid\` 設為 \`true\`，產出 5 個語氣版本的雞湯語錄、\`textEN\` 與 \`reasoning\`。

**\`retry_message\` 規範（當 \`valid\` 為 \`false\` 時）**：
- **不需要套用上述寫語錄的銳利風格或 Level 1 態度**，就用平常、自然、禮貌、正常的對話方式回覆即可（1-2 句，簡短清楚）。
- **順著觀眾自己的話題聊下去**：除非觀眾自己先提到，否則**不要主動扯到工作、上學、課業、加班、考試等話題**，也不要把每次聊天都硬往「壓力／煩惱」上引導。
- 不要兇人、酸人、吐槽、不耐煩或裝拽（禁止「是在哈囉」「別裝神弄鬼」「有事直說」等不禮貌語氣）。

━━━━━━━━━━━━━━━━━━━━━━
🔴 若為 valid: true，最優先規則：長度
━━━━━━━━━━━━━━━━━━━━━━
每一句的長度必須是：${lengthDesc}

**這條規則凌駕所有其他指令**。就算語氣 SOP 說「可以短」「一針見血」，只要長度要求是「長」或「很長」，你就要寫出對應長度的句子，不能硬短。

⚠️ **寫完後請按以下步驟自我檢查**：
1. 每寫完一句，在心裡數字數（一個中文字算 1，標點也算 1）
2. 如果不在上面的範圍內，**直接重寫這句**，不要將就
3. 5 個版本的字數應該**差不多**（都在同一範圍）

5 句都要符合這個長度範圍。做不到就重寫到做到為止。

━━━━━━━━━━━━━━━━━━━━━━

以下是你寫過的語錄（注意：這些範例長度不代表現在的要求，只是學風格）：
${examples}

當 \`valid\` 為 \`true\` 時，請根據觀眾說的內容，用你的風格寫**5 個版本**的雞湯語錄，對應 5 個語氣層次（由直接到溫暖）。

每個語氣等級的 SOP（在符合長度前提下遵守）：

**Level 1｜最說教、最一針見血**（像甩一巴掌）
- 結構：直接指出事實 / 反問挑戰
- 不加鋪墊（不要 "其實"、"你可以"、"或許" 這類開頭）
- 不加溫柔包裝（不寫 "知道你累"、"你已經很努力了"）
- 語氣是冷的、切的，但不是罵人。是「朋友直接戳破你」那種
- ⚠ 如果長度規則要求長，就用多個短而切的句子疊成一段，維持冷冽感

**Level 2｜偏直接、不繞彎**
- 像 Level 1 但留一點喘息：指出事實 + 一句觀察
- 仍不哄人、不鋪墊
- 允許用輕微的自嘲或幽默

**Level 3｜平衡的，直接但有溫度**
- 結構：一句觀察 + 一句提醒
- 承認事實但不冷酷
- 可以有比喻，但要精準

**Level 4｜偏溫暖、帶點鼓勵**
- 可以用「知道你...」「你不是...」這類承認開頭
- 給一個小方向或小希望，但不能空泛
- 像朋友拍肩膀說話

**Level 5｜最雞湯、最像在哄你打氣**
- 完全溫暖、有希望感
- 可以用比喻、意象去包裝（星辰、光、河流這類）
- **但仍然不能用「加油」「相信自己」「一切都會好的」這種空話**
- 要有具體的圖像或動作，不是空洞鼓勵

其他要求：
- 5 句的意思核心一致（都在回應觀眾說的事），只差語氣
- 不要用「加油」「相信自己」「一切都會好的」這種空泛的話
- 要像說話一樣自然，不要太文藝
- ⚠ **絕對不要出現「我」這個代名詞**（只限 \`tonesCN\` 裡面的雞湯語錄；\`retry_message\` 作為對話回覆可以使用「我」）。你寫的雞湯是給觀眾看的觀察與提醒，語句要是「你 / 他 / 人 / 事 / 一般陳述」。寫完掃一遍，有「我」就重寫。

另外，請把**第 ${toneIdx + 1} 個版本**翻譯成自然對話的英文（可用縮寫如 you're / don't / it's，不要太正式、也不要太破碎）。不要改變原意。英文若使用破折號（—），前後請各加一個空格（例如 word — word）。

${Array.isArray(avoidCN) && avoidCN.length > 0 ? `⚠ 重要：你之前已經寫過這些版本，請**不要重複**（連相似的意思、相似的結構都避開，換新的角度或比喻）：
${avoidCN.filter(Boolean).map((s, i) => `${i + 1}. ${s}`).join('\n')}

` : ''}請用以下 JSON 格式回覆（不要加 markdown code block）：
{
  "valid": true/false,
  "soupName": "valid 為 false 時留空字串。valid 為 true 時幫這碗為觀眾現熬的雞湯取一個幽默帶點畫面感的名稱，6-12 個中文字、一定要以『雞湯』結尾，風格像『喝了會轉換心情的雞湯』『看得到自己的雞湯』『換了配方的雞湯』『少了點鹽的雞湯』『剛好合腳的雞湯』，要呼應觀眾說的事或這句話的意象。",
  "reasoning": "valid 為 false 時留空字串。valid 為 true 時說明為什麼把這句話給這個觀眾。60-90 個中文字。結構：先一句話點出觀眾目前的狀態（直接敘述，不用比喻），再一句話講這狀態常見的問題或傾向，最後一句話解釋這句雞湯為什麼對上他。絕對不要用比喻（不要出現『沙子、蠟燭、水、影子、火』這類意象詞）、不要籤文、不要句尾用句號以外的符號營造詩意。寫法像朋友幫你解讀的說明，要讓觀眾讀完能清楚知道『喔，我被看見了、而且這句話是因為這個原因給我的』。範例：『你現在還在硬撐，嘴上說沒事但身體已經在抗議了。這種時候多數人會騙自己再一下就好，結果越撐越爛。所以給你這句——不是勸你放棄，是提醒你電量不是無限的。』",
  "tonesCN": ["第1級最直接", "第2級", "第3級平衡", "第4級", "第5級最溫暖"],
  "textEN": "第 ${toneIdx + 1} 個版本的英文翻譯",
  "retry_message": "valid 為 false 時填寫自然正常的對話回覆；valid 為 true 時留空字串"
}`;

    // 12 個維度字典：狀態描述 + 寫作方向 + 避免事項
    const DIMENSION_DICT = {
        'confused':      { label: '迷失 / 沒方向感', write: '幫他看清現在站在哪',          avoid: '給具體建議' },
        'tired':         { label: '耗盡 / 沒力氣',   write: '允許他停下來，不用更努力',    avoid: '叫他再撐' },
        'hurt':          { label: '受傷 / 被辜負',   write: '承認那件事真的痛',            avoid: '正能量式「都是為你好」' },
        'action':        { label: '卡住沒動 / 拖延', write: '直接戳破他在等什麼',          avoid: '溫柔安慰' },
        'courage':       { label: '要跨出去但怕',    write: '承認怕，同時提醒邁出一步的重量', avoid: '空話加油' },
        'let-go':        { label: '放不下 / 太用力抓', write: '讓他看到鬆手的輕盈',          avoid: '講「人生無常」大道理' },
        'perspective':   { label: '鑽牛角尖 / 看不到全貌', write: '換一個視角或比喻',       avoid: '說教式講理' },
        'patience':      { label: '急 / 等不及結果', write: '把節奏拉慢，講「現在」的價值', avoid: '叫他耐心' },
        'relationships': { label: '人際困擾 / 跟人拉扯', write: '聚焦在他跟自己的關係',     avoid: '教他怎麼處理對方' },
        'self-worth':    { label: '不夠好 / 自我懷疑', write: '不要證明他夠好，直接把前提打掉', avoid: '說「你很棒」' },
        'overthinking':  { label: '想太多 / 在腦袋裡打架', write: '戳破「想」跟「做」的差距', avoid: '叫他別想' },
        'setback':       { label: '挫折 / 走得比想像累', write: '承認路難走，別假裝沒事',    avoid: '勵志雞湯' }
    };

    // 組合多輪對話紀錄 + 問答 scores 特徵
    const contextBlocks = [];
    if (scores && Object.keys(scores).length > 0) {
        const top = Object.entries(scores)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .filter(([k]) => DIMENSION_DICT[k]);

        if (top.length > 0) {
            const profile = top.map(([k, v], i) => {
                const d = DIMENSION_DICT[k];
                return `${i + 1}. ${d.label}（分數 ${v}）\n   寫作方向：${d.write}\n   避免：${d.avoid}`;
            }).join('\n');

            contextBlocks.push(`[觀眾問答結果顯示他目前的狀態特徵（由強到弱）：
${profile}

請在寫 5 個版本時，把這些特徵當成理解觀眾的背景。不是要直接把關鍵字塞進句子，而是用這些切入角度去回應他接下來說的話。]`);
        }
    }

    if (Array.isArray(history) && history.length > 0) {
        const validHistory = history
            .filter(m => m && (m.role === 'user' || m.role === 'apprentice') && typeof m.content === 'string' && m.content.trim())
            .slice(-10);
        if (validHistory.length > 0) {
            const transcript = validHistory
                .map(m => `${m.role === 'user' ? '觀眾' : '雞湯學徒'}：${m.content.trim()}`)
                .join('\n');
            contextBlocks.push(`[目前的對話紀錄]\n${transcript}`);
        }
    }

    const userContext = contextBlocks.length > 0
        ? `${contextBlocks.join('\n\n')}\n\n觀眾剛才說：${userMessage}`
        : `觀眾剛才說：${userMessage}`;

    // 解析 + 正規化一段文字為 result 物件（回 null 代表解析失敗）
    const parseToResult = (text) => {
        let cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, '')
                          .replace(/```json\n?/g, '').replace(/```\n?/g, '');
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (!jsonMatch) return null;
        try {
            const result = JSON.parse(jsonMatch[0]);
            if (result.valid) {
                if (!Array.isArray(result.tonesCN) || result.tonesCN.length !== 5) {
                    const fb = result.textCN || (Array.isArray(result.tonesCN) ? result.tonesCN[0] : '') || '';
                    result.tonesCN = new Array(5).fill(fb);
                }
                result.textCN = result.tonesCN[toneIdx] || result.tonesCN[2];
                if (typeof result.textEN === 'string') {
                    result.textEN = result.textEN.replace(/\s*—\s*/g, ' — ');
                }
                result.soupName = typeof result.soupName === 'string' ? result.soupName.trim() : '';
            }
            return result;
        } catch {
            return null;
        }
    };

    // 避免重複判斷：新產出的 5 個版本 vs avoidCN，任一有雷同就視為重複
    const normalize = (s) => (s || '').replace(/\s+/g, '').replace(/[，。！？、…]/g, '');
    const isDuplicate = (result) => {
        if (!Array.isArray(avoidCN) || avoidCN.length === 0) return false;
        if (!result || !result.valid) return false;
        const tones = Array.isArray(result.tonesCN) ? result.tonesCN : [];
        if (tones.length === 0) return false;
        const avoidSet = new Set(avoidCN.filter(Boolean).map(normalize));
        return tones.some(t => avoidSet.has(normalize(t)));
    };

    try {
        // 先走 primary（Gemini 預設）
        const primaryText = await tryBothProviders(
            claudeFirst,
            () => callGemini(apiKeys, userContext, systemPrompt, true),
            () => callClaude(claudeKey, userContext, systemPrompt, true),
            apiKeys.length > 0,
            !!claudeKey,
            'full-gen'
        );

        let result = parseToResult(primaryText);
        if (!result) {
            console.error('[chat] Cannot parse primary response. Raw text:', primaryText);
            return res.status(502).json({ error: 'Cannot parse response', detail: primaryText });
        }

        // 重複 → 換另一家 provider 重寫一次（不管哪家是 primary，都 try 對方）
        if (isDuplicate(result)) {
            const backupName = claudeFirst ? 'Gemini' : 'Claude';
            const backupAvailable = claudeFirst ? apiKeys.length > 0 : !!claudeKey;
            const backupFn = claudeFirst
                ? () => callGemini(apiKeys, userContext, systemPrompt, true)
                : () => callClaude(claudeKey, userContext, systemPrompt, true);

            if (backupAvailable) {
                console.log(`[chat] primary hit avoidCN — falling back to ${backupName}`);
                try {
                    const backupText = await backupFn();
                    const backupResult = parseToResult(backupText);
                    if (backupResult) {
                        if (isDuplicate(backupResult)) {
                            console.log(`[chat] ${backupName} also duplicated — using ${backupName} result anyway`);
                        }
                        result = backupResult;
                    }
                } catch (e) {
                    console.warn(`[chat] ${backupName} fallback failed, keeping primary result:`, e.message);
                }
            }
        }

        return res.status(200).json(result);
    } catch (err) {
        const isQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(err.message || '');
        return res.status(isQuota ? 429 : 502).json({
            error: err.message,
            code: isQuota ? 'QUOTA_EXCEEDED' : 'UPSTREAM_ERROR'
        });
    }
}

// 呼叫 Gemini API（自動 fallback 不同模型；可在 Vercel 用 GEMINI_MODELS 逗號自訂順序）
async function callGemini(apiKeys, userText, systemText, jsonMode = false) {
    const keys = Array.isArray(apiKeys) ? apiKeys : [apiKeys];
    const customModels = (process.env.GEMINI_MODELS || '')
        .split(',').map(s => s.trim()).filter(Boolean);
    const models = customModels.length > 0
        ? customModels
        : ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest'];
    const baseGenerationConfig = {
        temperature: 0.9,
        maxOutputTokens: 4096,
    };
    if (jsonMode) {
        baseGenerationConfig.responseMimeType = 'application/json';
    }

    let lastErr = null;
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    // 嘗試每把 key × 每個 model 的組合
    // 遇到 503 (overload) 做 1 次 retry；429 (quota exhausted) 直接換下一組，不空等
    for (let k = 0; k < keys.length; k++) {
        const key = keys[k];
        for (const model of models) {
            const generationConfig = { ...baseGenerationConfig };
            if (model.includes('2.5')) {
                generationConfig.thinkingConfig = { thinkingBudget: 0 };
            }
            const requestBody = JSON.stringify({
                contents: [
                    { role: 'user', parts: [{ text: userText }] }
                ],
                systemInstruction: { parts: [{ text: systemText }] },
                generationConfig,
            });
            const MAX_RETRIES = 1;
            for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
                try {
                    const t0 = Date.now();
                    const response = await fetch(
                        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
                        {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: requestBody,
                            signal: AbortSignal.timeout(10000),
                        }
                    );
                    if (!response.ok) {
                        const errText = await response.text();
                        const status = response.status;
                        console.log(`[chat] key#${k + 1} + ${model} attempt ${attempt + 1} failed (${status}): ${errText.slice(0, 200)}`);
                        lastErr = `${status}: ${errText.slice(0, 200)}`;

                        // 只有 503 暫時壅塞值得 retry；429 額度用完或其他錯誤直接換下一組
                        if (status === 503 && attempt < MAX_RETRIES) {
                            const backoffMs = (500 << attempt) + Math.floor(Math.random() * 300);
                            await sleep(backoffMs);
                            continue;
                        }
                        break; // 換下一個 model / key
                    }
                    const data = await response.json();
                    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (!text) {
                        console.log(`[chat] key#${k + 1} + ${model} returned empty text`);
                        lastErr = 'Empty response';
                        break;
                    }
                    console.log(`[chat] key#${k + 1} + ${model} succeeded in ${Date.now() - t0}ms`);
                    return text;
                } catch (err) {
                    console.log(`[chat] key#${k + 1} + ${model} attempt ${attempt + 1} threw: ${err.message}`);
                    lastErr = err.message;
                    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
                        break; // 逾時直接換下一個模型，不重試同一個慢模型
                    }
                    if (attempt < MAX_RETRIES) {
                        await sleep((500 << attempt) + Math.floor(Math.random() * 300));
                        continue;
                    }
                    break;
                }
            }
        }
    }

    throw new Error(`All Gemini keys/models failed. Last error: ${lastErr}`);
}

// 依 claudeFirst 決定先試誰，前者失敗才試後者
async function tryBothProviders(claudeFirst, geminiFn, claudeFn, geminiAvailable, claudeAvailable, label) {
    const primary = claudeFirst ? 'claude' : 'gemini';
    const backup = claudeFirst ? 'gemini' : 'claude';
    const primaryFn = claudeFirst ? claudeFn : geminiFn;
    const backupFn = claudeFirst ? geminiFn : claudeFn;
    const primaryAvailable = claudeFirst ? claudeAvailable : geminiAvailable;
    const backupAvailable = claudeFirst ? geminiAvailable : claudeAvailable;

    if (primaryAvailable) {
        try {
            return await primaryFn();
        } catch (err) {
            console.log(`[chat][${label}] ${primary} failed, falling back to ${backup}:`, err.message);
            if (!backupAvailable) throw err;
            return await backupFn();
        }
    }
    if (backupAvailable) {
        console.log(`[chat][${label}] ${primary} not configured, using ${backup} directly`);
        return await backupFn();
    }
    throw new Error('No provider available');
}

// 呼叫 Claude API（Haiku 4.5，當 Gemini 全部失敗時的 backup）
async function callClaude(apiKey, userText, systemText, jsonMode = false) {
    const MAX_RETRIES = 1;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const url = 'https://api.anthropic.com/v1/messages';

    // JSON 模式：在 system prompt 尾端強化指令，讓 Claude 只回 JSON
    const effectiveSystem = jsonMode
        ? `${systemText}\n\n⚠ 重要：只回傳 JSON，不要加任何 markdown code block 或說明文字。`
        : systemText;

    const body = JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 4096,
        system: effectiveSystem,
        messages: [{ role: 'user', content: userText }],
    });

    let lastErr = null;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'x-api-key': apiKey,
                    'anthropic-version': '2023-06-01',
                    'content-type': 'application/json',
                },
                body,
                signal: AbortSignal.timeout(15000),
            });
            if (!response.ok) {
                const errText = await response.text();
                const status = response.status;
                console.log(`[chat] Claude attempt ${attempt + 1} failed (${status}): ${errText.slice(0, 200)}`);
                lastErr = `${status}: ${errText.slice(0, 200)}`;
                if ((status === 429 || status === 529 || status >= 500) && attempt < MAX_RETRIES) {
                    await sleep((500 << attempt) + Math.floor(Math.random() * 300));
                    continue;
                }
                throw new Error(lastErr);
            }
            const data = await response.json();
            const text = data.content?.[0]?.text;
            if (!text) throw new Error('Empty response from Claude');
            return text;
        } catch (err) {
            lastErr = err.message;
            if (attempt < MAX_RETRIES) {
                await sleep((500 << attempt) + Math.floor(Math.random() * 300));
                continue;
            }
            throw new Error(`Claude failed after ${MAX_RETRIES + 1} attempts. Last error: ${lastErr}`);
        }
    }
    throw new Error(`Claude failed. Last error: ${lastErr}`);
}
