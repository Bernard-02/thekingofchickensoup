// card.js — 從 URL hash 解卡片資料，排版成 1080×1920 → 拍成 PNG 當預覽，提供儲存
// URL 格式： https://.../card.html#d=<base64-url-of-json>
// JSON 欄位：{ n?, dt?, m?, cn, en?, r?, bg?, txt?, bd?, nb? }
//   n : 雞湯編號（可選，雞湯王使用）
//   dt: 日期字串 YYYYMMDD（可選，AI 雞湯學徒使用）
//   m : 吉祥物類型（'apprentice' 用雞湯學徒，其餘預設雞湯王）
//   cn: 中文語錄（必填）
//   en: 英文翻譯（可選）
//   r : reasoning/解讀文字（可選）
//   bg: 背景色 hex（預設 #f2f2f2）
//   txt: 文字色 hex（預設 #000）
//   bd: 邊框色 hex（預設 #000）
//   nb: 1 = 無邊框

(function () {
    'use strict';

    // iOS 的 <a download> 只會存到「檔案」，要叫出分享選單才有「儲存影像」進相簿
    const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    let imgFile = null;

    function decodeBase64Url(b64) {
        // base64url → base64
        const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
        const binary = atob(padded + '='.repeat((4 - padded.length % 4) % 4));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return new TextDecoder().decode(bytes);
    }

    function parseHash() {
        const hash = location.hash.replace(/^#/, '');
        if (!hash) return null;
        const params = new URLSearchParams(hash);
        const d = params.get('d');
        if (!d) return null;
        try {
            return JSON.parse(decodeBase64Url(d));
        } catch (e) {
            console.error('[card] 無法解析資料:', e);
            return null;
        }
    }

    function showError(msg) {
        document.getElementById('loading').style.display = 'none';
        const el = document.getElementById('error-msg');
        el.textContent = msg;
        el.style.display = '';
    }

    function setText(id, text) {
        const el = document.getElementById(id);
        el.textContent = text || '';
        el.style.display = text ? '' : 'none';
    }

    async function render(data) {
        if (!data || !data.cn) {
            showError('卡片資料壞掉了，再感應一次試試看？');
            return;
        }

        const topLabel = data.n ? `#${data.n}` : (data.dt ? `#${data.dt}` : '');
        setText('card-num', topLabel);
        setText('card-cn', data.cn);
        setText('card-en', data.en);
        setText('card-reasoning', data.r);

        // 樣式
        const card = document.getElementById('card');
        const bg = data.bg || '#f2f2f2';
        card.style.background = bg;
        card.style.color = data.txt || '#000000';
        card.style.borderColor = data.bd || '#000000';
        card.classList.toggle('no-border', !!data.nb);
        document.body.style.background = bg;

        // logo 與雞湯王：淺底用黑線，深底轉成白線（html2canvas 不支援 CSS filter）
        const [r, g, b] = [1, 3, 5].map(i => parseInt(bg.slice(i, i + 2), 16));
        const isLightBg = (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
        const logo = document.getElementById('card-logo');
        const mascot = document.getElementById('card-mascot');
        logo.src = isLightBg ? 'Logo/雞湯Logo.png' : 'Logo/雞湯Logo White.png';
        if (mascot) {
            mascot.src = data.m === 'apprentice' ? 'Images/雞湯學徒.png' : 'Images/雞湯王.png';
            await mascot.decode().catch(() => {});
            if (!isLightBg && mascot.naturalWidth) {
                const c = document.createElement('canvas');
                c.width = mascot.naturalWidth;
                c.height = mascot.naturalHeight;
                const ctx = c.getContext('2d');
                ctx.drawImage(mascot, 0, 0);
                const imgData = ctx.getImageData(0, 0, c.width, c.height);
                const d = imgData.data;
                for (let i = 0; i < d.length; i += 4) {
                    d[i] = 255 - d[i];
                    d[i + 1] = 255 - d[i + 1];
                    d[i + 2] = 255 - d[i + 2];
                }
                ctx.putImageData(imgData, 0, 0);
                mascot.src = c.toDataURL('image/png');
                await mascot.decode().catch(() => {});
            }
        }

        // 字型（unicode-range 分檔，要指定這段字才會載到對的檔）、logo / 圖片都到齊才拍
        await Promise.all([
            document.fonts.load('500 58px "Noto Sans TC"', data.cn),
            document.fonts.load('450 54px "Inter Local"', `${topLabel} ${data.en || ''}`),
            document.fonts.load('450 54px "Inter"', `${topLabel} ${data.en || ''}`).catch(() => {}),
            logo.decode().catch(() => {}),
        ]);
        await document.fonts.ready;

        try {
            const canvas = await html2canvas(card, { scale: 1, backgroundColor: null, logging: false });
            const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
            imgFile = new File([blob], `chicken-soup-${data.n || data.dt || 'quote'}.png`, { type: 'image/png' });
        } catch (e) {
            console.error('[card] 出圖失敗:', e);
            showError('卡片做不出來，重新整理再試一次？');
            return;
        }

        const stage = document.getElementById('card-stage');
        const img = document.getElementById('card-img');
        if (img.src) URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(imgFile);
        if (stage) stage.style.display = '';
        img.style.display = '';
        document.getElementById('loading').style.display = 'none';
        const hintEl = document.getElementById('hint');
        if (hintEl) {
            hintEl.textContent = matchMedia('(pointer: coarse)').matches
                ? '點擊或長按圖片即可儲存'
                : '點擊圖片即可下載';
            hintEl.style.color = isLightBg ? '' : '#aaaaaa';
            hintEl.style.display = '';
        }
    }

    window.savePNG = async function () {
        if (!imgFile) return;
        if (IS_IOS && navigator.canShare && navigator.canShare({ files: [imgFile] })) {
            try { await navigator.share({ files: [imgFile] }); } catch (e) { /* 使用者關掉分享選單 */ }
            return;
        }
        const link = document.createElement('a');
        link.download = imgFile.name;
        link.href = document.getElementById('card-img').src;
        link.click();
    };

    // 鍵盤操作支援（Enter / Space 下載）
    const cardImgEl = document.getElementById('card-img');
    if (cardImgEl) {
        cardImgEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                window.savePNG();
            }
        });
    }

    // 滑鼠 hover 3D 傾斜 + 方向性陰影（僅桌機滑鼠、尊重 reduced-motion、卡片位置固定不動）
    const cardStageEl = document.getElementById('card-stage');
    if (cardStageEl && cardImgEl && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const MAX_TILT = 5;
        const LERP = 0.14;
        const rest = { rx: 0, ry: 0, scale: 1, shadowOpacity: 0, sx: 0, sy: 0 };
        const cur = { ...rest };
        const target = { ...rest };
        let isHovering = false;
        let isPressed = false;
        let rafId = null;

        const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
        const startLoop = () => {
            if (rafId === null) rafId = requestAnimationFrame(tick);
        };
        const tick = () => {
            rafId = null;
            let maxDelta = 0;
            for (const key of Object.keys(cur)) {
                const delta = target[key] - cur[key];
                cur[key] += delta * LERP;
                if (Math.abs(delta) > maxDelta) maxDelta = Math.abs(delta);
            }

            cardImgEl.style.transform =
                `rotateX(${cur.rx.toFixed(3)}deg) rotateY(${cur.ry.toFixed(3)}deg) scale(${cur.scale.toFixed(4)})`;

            if (cur.shadowOpacity > 0.002) {
                const a1 = (0.10 * cur.shadowOpacity).toFixed(4);
                const a2 = (0.05 * cur.shadowOpacity).toFixed(4);
                cardImgEl.style.boxShadow =
                    `${cur.sx.toFixed(1)}px ${cur.sy.toFixed(1)}px 28px rgba(0, 0, 0, ${a1}), 0 4px 10px rgba(0, 0, 0, ${a2})`;
            } else {
                cardImgEl.style.boxShadow = 'none';
            }

            if (maxDelta >= 0.005 || target.shadowOpacity > 0) {
                startLoop();
            } else {
                Object.assign(cur, rest);
                cardImgEl.style.transform = '';
                cardImgEl.style.boxShadow = '';
                cardImgEl.classList.remove('is-tilting');
            }
        };

        const updateTargetFromPointer = (e) => {
            const rect = cardStageEl.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const nx = clamp((e.clientX - rect.left) / rect.width - 0.5, -0.5, 0.5);
            const ny = clamp((e.clientY - rect.top) / rect.height - 0.5, -0.5, 0.5);
            target.ry = nx * 2 * MAX_TILT;
            target.rx = -ny * 2 * MAX_TILT;
            target.scale = isPressed ? 0.99 : 1.012;
            target.shadowOpacity = 1;
            target.sx = -nx * 16;
            target.sy = 14 - ny * 12;
            cardImgEl.classList.add('is-tilting');
            startLoop();
        };

        cardStageEl.addEventListener('pointerenter', (e) => {
            if (e.pointerType && e.pointerType !== 'mouse') return;
            isHovering = true;
            updateTargetFromPointer(e);
        });
        cardStageEl.addEventListener('pointermove', (e) => {
            if (e.pointerType && e.pointerType !== 'mouse') return;
            isHovering = true;
            updateTargetFromPointer(e);
        });
        cardStageEl.addEventListener('pointerdown', (e) => {
            if (e.pointerType && e.pointerType !== 'mouse') return;
            isPressed = true;
            if (isHovering) updateTargetFromPointer(e);
        });
        cardStageEl.addEventListener('pointerup', (e) => {
            if (e.pointerType && e.pointerType !== 'mouse') return;
            isPressed = false;
            if (isHovering) updateTargetFromPointer(e);
        });
        cardStageEl.addEventListener('pointerleave', (e) => {
            if (e.pointerType && e.pointerType !== 'mouse') return;
            isHovering = false;
            isPressed = false;
            Object.assign(target, rest);
            startLoop();
        });
    }

    // 啟動
    const data = parseHash();
    if (data) {
        render(data);
    } else {
        showError('這個網址沒有帶卡片資料，請從裝置那邊感應一次。');
    }

    // hash 改變時重新渲染（例如從另一張卡片來）
    window.addEventListener('hashchange', () => {
        const d = parseHash();
        if (d) render(d);
    });
})();
