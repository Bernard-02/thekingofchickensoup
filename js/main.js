// 用戶選擇（動態，key 為問題 id）
let userSelection = {};

// 問題資料
let questions = [];
let currentQuestionIndex = 0;
let currentSelectedValue = null;
let currentSelectedOption = null; // 新增：用來暫存完整的選項物件
let userAnswers = [];             // 新增：儲存所有答題的完整物件（包含 scores）
let finalQuizResult = null;       // 新增：儲存測驗算出來的結果

// 顯示指定view（帶淡入淡出效果）
// 離開 info-website-view 時要清的 timer / 動畫
let decodeOpenTimer = null;
window.clearDecodeOpenTimer = function() {
    if (decodeOpenTimer) { clearTimeout(decodeOpenTimer); decodeOpenTimer = null; }
};
window.setDecodeOpenTimer = function(fn, delay) {
    if (decodeOpenTimer) clearTimeout(decodeOpenTimer);
    decodeOpenTimer = setTimeout(() => {
        decodeOpenTimer = null;
        fn();
    }, delay);
};

let viewTransitionTimer = null;
let viewTransitionRaf = null;

window.showView = function(viewId) {
    const nextView = document.getElementById(viewId);
    const logo = document.getElementById('logo');

    if (!nextView) return;

    // 取消上一次尚未完成的切換，避免快速連點造成兩個畫面重疊顯示
    if (viewTransitionTimer) { clearTimeout(viewTransitionTimer); viewTransitionTimer = null; }
    if (viewTransitionRaf) { cancelAnimationFrame(viewTransitionRaf); viewTransitionRaf = null; }

    const activeViews = Array.from(document.querySelectorAll('.view-container.active'));
    const otherActiveViews = activeViews.filter(v => v !== nextView);

    // 離開 info-website-view：清 timer + 關 panel + 停粒子，避免殘留
    if (activeViews.some(v => v.id === 'info-website-view') && viewId !== 'info-website-view') {
        if (decodeOpenTimer) { clearTimeout(decodeOpenTimer); decodeOpenTimer = null; }
        if (typeof stopParticles === 'function') stopParticles();
        const panel = document.getElementById('quote-slide-panel');
        const backdrop = document.getElementById('quote-slide-backdrop');
        if (panel) panel.classList.remove('open');
        if (backdrop) backdrop.classList.remove('open');
        window.currentOpenedQuoteNumber = null;
    }

    // 切換 view 就取消所有殘留的掃描 hold 計時
    if (otherActiveViews.length > 0 && typeof window.cancelRevealHold === 'function') {
        window.cancelRevealHold();
    }

    // 清掉開場動畫可能殘留在 #logo 上的 inline opacity，確保 .hidden class 生效
    if (logo && otherActiveViews.length > 0) {
        gsap.killTweensOf(logo, 'opacity');
        gsap.set(logo, { clearProps: 'opacity' });
    }

    // 控制全域 Logo 顯示/隱藏 (資訊頁有專屬左下角 Logo；原句頁展開脈絡時由 footer 內的 logo 無縫接手)
    const isContextOpen = viewId === 'quote-reveal-view' && nextView.classList.contains('context-open');
    const shouldHideLogo = viewId === 'info-website-view';
    const syncLogoForTarget = () => {
        if (!logo) return;
        if (shouldHideLogo) {
            logo.classList.remove('logo-fade-in', 'logo-docked-hidden');
            logo.classList.add('hidden');
        } else if (isContextOpen) {
            logo.classList.remove('hidden', 'logo-fade-in');
            logo.classList.add('logo-docked-hidden');
        } else {
            logo.classList.remove('logo-docked-hidden');
            logo.classList.add('logo-fade-in');
            logo.classList.remove('hidden');
        }
    };

    if (viewId === 'info-website-view' && typeof updateInfoBackButton === 'function') {
        updateInfoBackButton();
    }

    if (otherActiveViews.length > 0) {
        otherActiveViews.forEach(v => {
            v.classList.remove('fade-in');
            v.classList.add('fade-out');
        });
        // 目標頁需要隱藏 logo 時，與畫面 fade-out（0.3s ease-out）同步淡出
        if (logo && shouldHideLogo) {
            logo.classList.remove('logo-fade-in', 'logo-docked-hidden');
            logo.classList.add('hidden');
        }
        viewTransitionTimer = setTimeout(() => {
            viewTransitionTimer = null;
            document.querySelectorAll('.view-container').forEach(v => {
                if (v !== nextView) v.classList.remove('active', 'fade-out', 'fade-in', 'visible');
            });
            nextView.classList.remove('fade-out', 'fade-in');
            nextView.classList.add('active');
            viewTransitionRaf = requestAnimationFrame(() => {
                viewTransitionRaf = null;
                nextView.classList.add('fade-in');
                syncLogoForTarget();
            });
        }, 300);
    } else {
        document.querySelectorAll('.view-container').forEach(v => {
            if (v !== nextView) v.classList.remove('active', 'fade-out', 'fade-in', 'visible');
        });
        nextView.classList.remove('fade-out');
        nextView.classList.add('active', 'fade-in');
        syncLogoForTarget();
    }

    console.log('显示页面:', viewId);
};

const showView = window.showView;

// Accordion 開合（GSAP 動畫）
window.toggleAccordion = function(btn) {
    const content = btn.nextElementSibling;
    const icon = btn.querySelector('.accordion-icon');
    const isOpen = content._accordionOpen;

    if (isOpen) {
        gsap.to(content, {
            height: 0,
            paddingTop: 0,
            paddingBottom: 0,
            duration: 0.35,
            ease: 'sine.inOut',
            onComplete: () => {
                content.style.display = 'none';
                content._accordionOpen = false;
            }
        });
        icon.textContent = 'add';
    } else {
        // 先隱藏地測量目標高度與 padding
        content.style.visibility = 'hidden';
        content.style.display = 'block';
        content.style.overflow = 'hidden';
        content.style.height = 'auto';
        content.style.paddingTop = '';
        content.style.paddingBottom = '';
        const targetHeight = content.scrollHeight;
        const computed = window.getComputedStyle(content);
        const targetPaddingTop = parseFloat(computed.paddingTop) || 0;
        const targetPaddingBottom = parseFloat(computed.paddingBottom) || 0;

        // 復原 visibility，從 0 開始動畫
        content.style.visibility = '';
        gsap.fromTo(content,
            { height: 0, paddingTop: 0, paddingBottom: 0 },
            {
                height: targetHeight,
                paddingTop: targetPaddingTop,
                paddingBottom: targetPaddingBottom,
                duration: 0.35,
                ease: 'sine.inOut',
                onComplete: () => {
                    content.style.height = 'auto';
                    content._accordionOpen = true;
                }
            }
        );
        icon.textContent = 'remove';
    }
};

// 通用 scroll-in 動畫（IntersectionObserver）
const scrollObservers = {};
const infoAnimatedTabs = new Set();

function initScrollAnim(key, targets) {
    if (scrollObservers[key]) scrollObservers[key].disconnect();

    const scrollRoot = document.getElementById('info-right-panel');
    gsap.set(targets, { opacity: 0, y: 20 });

    let batchTimer = null;
    let batch = [];

    scrollObservers[key] = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                batch.push(entry.target);
                scrollObservers[key].unobserve(entry.target);
            }
        });

        // 收集同一幀內的所有 entry，再一起做 stagger
        clearTimeout(batchTimer);
        batchTimer = setTimeout(() => {
            batch.forEach((el, i) => {
                gsap.to(el, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', delay: i * 0.06, clearProps: 'opacity,transform' });
            });
            batch = [];
        }, 20);
    }, { root: scrollRoot, threshold: 0.1 });

    targets.forEach(el => scrollObservers[key].observe(el));
}

function initResearchScrollAnim(pane) {
    const targets = Array.from(pane.querySelectorAll('[data-scroll-anim]'));
    initScrollAnim('research', targets);
}

function initQuotesScrollAnim(items) {
    if (scrollObservers['quotes']) scrollObservers['quotes'].disconnect();

    const scrollRoot = document.getElementById('info-right-panel');
    gsap.set(items, { opacity: 0, y: 40 });

    let initialBatch = true;
    let initialOrder = 0;

    scrollObservers['quotes'] = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const el = entry.target;
                const delay = initialBatch ? initialOrder * 0.05 : 0;
                initialOrder++;
                gsap.to(el, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', delay });
                scrollObservers['quotes'].unobserve(el);
            }
        });

        // 初始批次結束後，後續 scroll 進來的立刻出現
        setTimeout(() => { initialBatch = false; }, 50);
    }, { root: scrollRoot, threshold: 0.1 });

    items.forEach(el => scrollObservers['quotes'].observe(el));
}

// 切換資訊網站面板
window.switchInfoTab = function(tabId) {
    // 隱藏所有面板
    document.querySelectorAll('.info-pane').forEach(pane => pane.classList.add('hidden'));

    // 重置所有導航按鈕
    document.querySelectorAll('.info-nav-btn').forEach(btn => {
        btn.classList.remove('active-tab');
    });

    // 顯示目標面板
    const targetPane = document.getElementById(`info-pane-${tabId}`);
    if (targetPane) {
        targetPane.classList.remove('hidden');

        if (!infoAnimatedTabs.has(tabId)) {
            infoAnimatedTabs.add(tabId);
            if (tabId === 'about') {
                // About：只針對目前語言的段落與社群連結做進場動畫（僅第一次進入時播放）
                const activeAboutSelector = infoLang === 'en' ? '#about-en p' : '#about-zh p';
                const paragraphs = Array.from(targetPane.querySelectorAll(`${activeAboutSelector}, .social-link-btn`));
                gsap.fromTo(paragraphs,
                    { opacity: 0, y: 16 },
                    { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', stagger: 0.1, clearProps: 'opacity,transform' }
                );
            } else if (tabId === 'research') {
                // Research：scroll into view 才觸發動畫（僅第一次初始化，避免切回重播）
                initResearchScrollAnim(targetPane);
            } else {
                const children = Array.from(targetPane.children);
                gsap.fromTo(children,
                    { opacity: 0, y: 20 },
                    { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', stagger: 0.08, clearProps: 'opacity,transform' }
                );
            }
        } else if (tabId === 'about') {
            const allAboutTargets = targetPane.querySelectorAll('#about-zh p, #about-en p, .social-link-btn');
            gsap.killTweensOf(allAboutTargets);
            gsap.set(allAboutTargets, { clearProps: 'opacity,transform' });
        } else if (tabId !== 'research') {
            const children = Array.from(targetPane.children);
            gsap.killTweensOf(children);
            gsap.set(children, { clearProps: 'opacity,transform' });
        }
    }

    // 加底線到 active 按鈕
    const targetBtn = document.getElementById(`tab-btn-${tabId}`);
    if (targetBtn) targetBtn.classList.add('active-tab');

    // 右側內容回到頂部
    const rightPanel = document.getElementById('info-right-panel');
    if (rightPanel) rightPanel.scrollTop = 0;

    // Research anchor 展開/收合
    const researchAnchors = document.getElementById('research-anchors');
    if (tabId === 'research') {
        researchAnchors.classList.remove('hidden');
    } else {
        researchAnchors.classList.add('hidden');
    }
};

// 回到 info 頁面右側頂部
window.scrollInfoToTop = function() {
    const rightPanel = document.getElementById('info-right-panel');
    if (rightPanel) rightPanel.scrollTo({ top: 0, behavior: 'smooth' });
};

// Scroll 到 research 指定 part
window.scrollToResearchPart = function(event, partId) {
    event.preventDefault();

    const target = document.getElementById(partId);
    if (!target) return;

    // 更新 anchor btn 的 active 狀態
    document.querySelectorAll('.research-anchor-btn').forEach(btn => {
        btn.classList.remove('active-anchor');
    });
    event.currentTarget.classList.add('active-anchor');

    // scroll（桌機對齊 pt-24 的 96px；手機上方已有 #info-left-panel 的底部留白，對齊 .info-pane 的 12px 上內距）
    const scrollParent = document.querySelector('#info-pane-research').parentElement;
    const offset = window.innerWidth < 768 ? 12 : 96;
    scrollParent.scrollTo({ top: Math.max(0, target.offsetTop - offset), behavior: 'smooth' });
};

// 導航
const GUIDE_STEPS = [
    { text: '歡迎來到雞湯王的熬製秘所，\n現在請跟著我的步伐\n獲得專屬於你的雞湯！', btn: '下一步',     image: 'Images/雞湯王出場.png' },
    { text: '請回答5個問題獲取雞湯的製作原料',                                         btn: 'ok，我已了解', image: 'Images/5個問題.png'     },
];
let guideStepIndex = 0;

function goToGuide() {
    preloadImageBatch(PRELOAD_TIER_2, 6);
    showView('guide-view');

    const textEl = document.getElementById('guide-text');
    const btn = document.getElementById('guide-btn');
    const imgEl = document.getElementById('guide-image');

    guideStepIndex = 0;
    textEl.textContent = GUIDE_STEPS[0].text;
    btn.textContent = GUIDE_STEPS[0].btn;
    if (imgEl) imgEl.src = GUIDE_STEPS[0].image;

    gsap.set([imgEl, textEl, btn], { opacity: 0 });
    gsap.set(btn, { y: 20, pointerEvents: 'none' });

    gsap.to(imgEl, { opacity: 1, duration: 0.8, ease: 'power2.out', delay: 0.1 });
    gsap.to(textEl, { opacity: 1, duration: 0.8, ease: 'power2.out', delay: 0.3 });
    gsap.to(btn, { opacity: 1, y: 0, pointerEvents: 'auto', duration: 0.6, ease: 'power2.out', delay: 0.9 });
}

function advanceGuide() {
    const textEl = document.getElementById('guide-text');
    const btn = document.getElementById('guide-btn');
    const imgEl = document.getElementById('guide-image');

    // 第二步之後 → 進入問題
    if (guideStepIndex >= GUIDE_STEPS.length - 1) {
        goToQuestions();
        return;
    }

    // 原地替換文字：fade out → swap → stagger fade in（跟成品頁同一套節奏）
    gsap.set(btn, { pointerEvents: 'none' });
    gsap.to([imgEl, textEl, btn], {
        opacity: 0,
        duration: 0.35,
        ease: 'power2.in',
        onComplete: () => {
            guideStepIndex++;
            const next = GUIDE_STEPS[guideStepIndex];
            textEl.textContent = next.text;
            btn.textContent = next.btn;
            if (imgEl) imgEl.src = next.image;

            gsap.set([imgEl, textEl, btn], { opacity: 0, y: 10 });
            gsap.to(imgEl, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' });
            gsap.to(textEl, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', delay: 0.15 });
            gsap.to(btn, {
                opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', delay: 0.75,
                onStart: () => { btn.style.pointerEvents = 'auto'; }
            });
        }
    });
}

function goToQuestions() {
    preloadImageBatch(PRELOAD_TIER_2, 6);
    currentQuestionIndex = 0;
    userSelection = {};
    userAnswers = [];
    currentSelectedValue = null;
    currentSelectedOption = null;
    finalQuizResult = null;
    window.finalQuizResult = null;
    infoReturnView = null;
    resetBookContextState();
    renderQuestion(currentQuestionIndex);
    showView('question-view');
}

function restart() {
    userSelection = {};
    currentQuestionIndex = 0;
    currentSelectedValue = null;
    currentSelectedOption = null;
    userAnswers = [];
    finalQuizResult = null;
    window.finalQuizResult = null;
    infoReturnView = null;
    hasCookedThisSession = false;
    resetBookContextState();
    cancelActiveChat();
    if (typeof applyInfoLang === 'function') applyInfoLang('zh', false);
    infoAnimatedTabs.clear();
    if (scrollObservers['research']) {
        scrollObservers['research'].disconnect();
        delete scrollObservers['research'];
    }
    const researchAnimTargets = document.querySelectorAll('#info-pane-research [data-scroll-anim]');
    if (researchAnimTargets.length) {
        gsap.killTweensOf(researchAnimTargets);
        gsap.set(researchAnimTargets, { clearProps: 'opacity,transform' });
    }
    // AI 聊天狀態也要清，避免下一個使用者看到上一個人的結果
    chatAIResult = null;
    lastChatMessage = '';
    chatHistory = [];
    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
        chatInput.value = '';
        chatInput.style.height = 'auto';
    }
    // 燈條回到 idle 白色呼吸
    if (typeof window.sendLedMode === 'function') window.sendLedMode('idle');
    showView('home-view');
}

// 渲染問題
function renderQuestion(index) {
    const q = questions[index];
    if (!q) return;

    // 問題文字（fade in）
    const questionEl = document.getElementById('question-text');
    // ponytail: 「…」內不斷行，不會從引號中間切（questions.json 是作者自己寫的，直接 innerHTML）
    questionEl.innerHTML = q.text.replace(/「[^」]*」/g, m => `<span style="white-space:nowrap">${m}</span>`);
    gsap.fromTo(questionEl, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' });

    // 英文題目（已隱藏，保留元素避免版面位移）
    const questionEnEl = document.getElementById('question-text-en');
    if (questionEnEl) questionEnEl.textContent = '';

    // 進度（容器選擇題不顯示題號，並標記 is-container-choice 讓選項卡對齊畫面垂直中線）
    const questionView = document.getElementById('question-view');
    if (questionView) questionView.classList.toggle('is-container-choice', q.type === 'container-choice');
    const progressEl = document.getElementById('question-progress');
    if (q.type === 'container-choice') {
        progressEl.textContent = '';
        progressEl.style.visibility = 'hidden';
    } else {
        // 容器選擇題不計入總數：用除了 container-choice 以外的題數做分母
        const totalQs = questions.filter(qq => qq.type !== 'container-choice').length;
        progressEl.textContent = `${index + 1} / ${totalQs}`;
        progressEl.style.visibility = 'visible';
    }

    // 選項
    const optionsContainer = document.getElementById('question-options');
    optionsContainer.innerHTML = '';
    currentSelectedValue = null;
    currentSelectedOption = null;

    // 確定按鈕
    const confirmBtn = document.getElementById('confirm-question');
    confirmBtn.classList.remove('visible');
    confirmBtn.style.display = '';

    // 右下角雞湯王：所有題型都顯示，預設睜眼；container-choice 預設沒輔助文字，點擊鍋子才出現
    const mascot = document.getElementById('question-mascot');
    const mascotWrap = document.getElementById('question-mascot-wrap');
    const mascotHint = document.getElementById('question-mascot-hint');
    if (mascot) mascot.src = 'Images/雞湯王.png';
    if (mascotHint) {
        mascotHint.textContent = '';
        mascotHint.style.opacity = '0';
    }
    if (mascotWrap) {
        mascotWrap.style.display = 'flex';
        mascotWrap.classList.remove('mascot-speaking', 'mascot-muted');
    }

    // 左下角雞湯學徒：只在 container-choice 出現
    const mascotWrapLeft = document.getElementById('question-mascot-wrap-left');
    const mascotHintLeft = document.getElementById('question-mascot-hint-left');
    if (mascotHintLeft) {
        mascotHintLeft.textContent = '';
        mascotHintLeft.style.opacity = '0';
    }
    if (mascotWrapLeft) {
        mascotWrapLeft.style.display = (q.type === 'container-choice') ? 'flex' : 'none';
        mascotWrapLeft.classList.remove('mascot-speaking', 'mascot-muted');
    }

    const containerQuote = document.getElementById('container-choice-quote');
    if (containerQuote) {
        containerQuote.textContent = '';
        containerQuote.style.opacity = '0';
    }

    // 題目 fade in 0.6s 結束後選項緊接進場
    const optionStartDelay = 0.65;

    if (q.type === 'container-choice') {
        renderContainerChoice(q, optionsContainer, confirmBtn, optionStartDelay);
    } else {
        renderSingleChoice(q, optionsContainer, confirmBtn, optionStartDelay);
    }
}

function renderSingleChoice(q, optionsContainer, confirmBtn, optionStartDelay) {
    optionsContainer.classList.remove('container-choice-layout');

    q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.setAttribute('data-value', opt.value);

        const numberSpan = document.createElement('span');
        numberSpan.className = 'option-number';
        numberSpan.textContent = `${'①②③④⑤⑥⑦⑧'[i]}`;

        btn.appendChild(numberSpan);
        btn.appendChild(document.createTextNode(opt.text));
        optionsContainer.appendChild(btn);

        gsap.set(btn, { opacity: 0, y: 20, pointerEvents: 'none' });
        gsap.to(btn, { opacity: 1, y: 0, pointerEvents: 'auto', duration: 0.5, ease: 'power2.out', delay: optionStartDelay + i * 0.1 });

        btn.addEventListener('click', () => {
            optionsContainer.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            currentSelectedValue = opt.value;
            currentSelectedOption = opt;
            confirmBtn.classList.add('visible');
            // 雞湯王閉眼（有選項被選時）
            const mascot = document.getElementById('question-mascot');
            if (mascot) mascot.src = 'Images/雞湯王閉眼.png';
        });
    });
}

// 容器選擇題的標題對應到圖檔
const CONTAINER_IMAGE_BY_TITLE = {
    '雞湯學徒的鍋子': 'Images/雞湯學徒的鍋子.png',
    '雞湯王的鍋子':   'Images/雞湯王的鍋子.png',
};

// 容器選擇題：hover / 點擊鍋子後，在下方剩餘空間正中央以「」顯示對應角色對白＋署名，並呼應角落角色
const CONTAINER_HINT_BY_TITLE = {
    '雞湯學徒的鍋子': {
        text: '「我跟著雞湯王學煮雞湯已經有3個月的時間了」',
        speaker: '雞湯學徒',
        side: 'left',
    },
    '雞湯王的鍋子': {
        text: '「我用了接近1年熬製的雞湯，還不來品嘗？」',
        speaker: '雞湯王',
        side: 'right',
    },
};

function renderContainerChoice(q, optionsContainer, confirmBtn, optionStartDelay) {
    optionsContainer.classList.add('container-choice-layout');

    // PC（有 hover 的精準指標）：hover 選項即顯示人物對白、點擊直接進下一頁，隱藏確定按鈕
    // 手機／觸控（無 hover）：保留「點選看對白 → 按確定」避免看不到人物對白
    const isDesktopHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (isDesktopHover) {
        confirmBtn.style.display = 'none';
    }

    const quoteEl = document.getElementById('container-choice-quote');
    const mascotRight = document.getElementById('question-mascot-wrap');
    const mascotLeft = document.getElementById('question-mascot-wrap-left');

    const showMascotHint = (title) => {
        const info = CONTAINER_HINT_BY_TITLE[title];
        if (quoteEl) {
            if (info) {
                quoteEl.textContent = info.text;
                const sp = document.createElement('span');
                sp.className = 'container-choice-speaker';
                sp.textContent = `— ${info.speaker}`;
                quoteEl.appendChild(sp);
                quoteEl.style.opacity = '1';
            } else {
                quoteEl.style.opacity = '0';
            }
        }
        if (mascotLeft && mascotRight && info) {
            mascotLeft.classList.toggle('mascot-speaking', info.side === 'left');
            mascotLeft.classList.toggle('mascot-muted', info.side !== 'left');
            mascotRight.classList.toggle('mascot-speaking', info.side === 'right');
            mascotRight.classList.toggle('mascot-muted', info.side !== 'right');
        }
    };

    const hideMascotHints = () => {
        if (quoteEl) quoteEl.style.opacity = '0';
        if (mascotLeft) mascotLeft.classList.remove('mascot-speaking', 'mascot-muted');
        if (mascotRight) mascotRight.classList.remove('mascot-speaking', 'mascot-muted');
    };

    let submitted = false;

    q.options.forEach((opt, i) => {
        const box = document.createElement('button');
        box.className = 'container-choice-box';
        box.setAttribute('data-value', opt.value);

        const imgSrc = CONTAINER_IMAGE_BY_TITLE[opt.title];
        let imgEl;
        if (imgSrc) {
            imgEl = document.createElement('img');
            imgEl.src = imgSrc;
            imgEl.alt = opt.title || '';
            imgEl.className = 'container-choice-image';
        } else {
            imgEl = document.createElement('div');
            imgEl.className = 'container-choice-image';
            imgEl.textContent = '圖案';
        }

        const titleEl = document.createElement('div');
        titleEl.className = 'container-choice-title';
        titleEl.textContent = opt.title || '';

        const textEl = document.createElement('div');
        textEl.className = 'container-choice-text';
        textEl.textContent = opt.text;

        box.appendChild(imgEl);
        box.appendChild(titleEl);
        box.appendChild(textEl);
        optionsContainer.appendChild(box);

        gsap.set(box, { opacity: 0, y: 20, pointerEvents: 'none' });
        gsap.to(box, { opacity: 1, y: 0, pointerEvents: 'auto', duration: 0.5, ease: 'power2.out', delay: optionStartDelay + i * 0.1 });

        if (isDesktopHover) {
            box.addEventListener('mouseenter', () => showMascotHint(opt.title));
            box.addEventListener('focus', () => showMascotHint(opt.title));
            box.addEventListener('mouseleave', hideMascotHints);
            box.addEventListener('blur', hideMascotHints);
            box.addEventListener('click', () => {
                if (submitted) return;
                submitted = true;
                optionsContainer.querySelectorAll('.container-choice-box').forEach(b => b.classList.remove('selected'));
                box.classList.add('selected');
                currentSelectedValue = opt.value;
                currentSelectedOption = opt;
                confirmQuestion();
            });
        } else {
            box.addEventListener('click', () => {
                optionsContainer.querySelectorAll('.container-choice-box').forEach(b => b.classList.remove('selected'));
                box.classList.add('selected');
                currentSelectedValue = opt.value;
                currentSelectedOption = opt;
                confirmBtn.classList.add('visible');
                showMascotHint(opt.title);
            });
        }
    });
}

// 確定按鈕點擊 → 前進到下一題或分叉
function confirmQuestion() {
    if (!currentSelectedValue) return;

    const q = questions[currentQuestionIndex];
    userSelection[q.id] = currentSelectedValue;
    userAnswers.push(currentSelectedOption); // 儲存包含計分的完整物件
    console.log(`${q.id} 確認:`, currentSelectedValue);

    // Q8（最後一題）— 分叉
    if (currentQuestionIndex === questions.length - 1) {
        if (window.nfcManager) {
            nfcManager.userAnswers = userAnswers; // 把完整的計分陣列交給 NFC Manager
        }
        if (currentSelectedValue === 'chat') {
            // 先過 intro 畫面說明要跟 AI 對話，按確定才進真正的 chat-view
            showView('chat-intro-view');
        } else {
            // 跳過 NFC，直接計算結果並顯示轉譯
            calculateAndShowTranslation();
        }
        return;
    }

    // 下一題
    currentQuestionIndex++;
    currentSelectedValue = null;
    renderQuestion(currentQuestionIndex);
}

// 計算結果並顯示轉譯
async function calculateAndShowTranslation() {
    try {
        // 載入雞湯資料
        const response = await fetch('data/quotes-selected.json');
        let quotes = await response.json();

        // 從 selected 的 100 筆中選（= 有實體 NFC 卡的那 100 句）
        quotes = quotes.slice(0, 100);

        // 動態載入 3D 計分大腦
        const { getQuizResult } = await import('./quizLogic.js');
        finalQuizResult = getQuizResult(userAnswers, quotes);
        window.finalQuizResult = finalQuizResult;

        console.log(`🎯 測驗匹配選中: #${finalQuizResult.quote.number} (痛點組合: ${finalQuizResult.userCombo.join(', ')})`);

        // 直接進入熬製頁（食材結果保留在記憶體，畫面不額外顯示）
        goToCooking();
    } catch (error) {
        console.error('計算結果失敗:', error);
    }
}

// ========== 食材清單 → 熬製 → 雞湯成品 ==========

// 語錄的象限 → 四種食材份量
// 邏輯：主象限對應的食材「明顯多」、次象限「稍微多」、其他維持底線
// 對應：IP=調味料（衝）/ IR=水（淡）/ SP=蔥薑蒜（暖）/ SR=雞（紮實）
const QUADRANT_TO_INGREDIENT = { IP: 'seasoning', IR: 'water', SP: 'aromatics', SR: 'chicken' };

const INGREDIENT_SPEC = {
    chicken:   { name: '雞',     unit: 'g',  base: 200, primaryBoost: 250, secondaryBoost: 100, img: 'Images/雞.png'     },
    water:     { name: '水',     unit: 'ml', base: 400, primaryBoost: 400, secondaryBoost: 150, img: 'Images/水.png'     },
    aromatics: { name: '蔥薑蒜', unit: '份', base: 2,   primaryBoost: 3,   secondaryBoost: 1,   img: 'Images/葱薑蒜.png' },
    seasoning: { name: '調味料', unit: 'g',  base: 5,   primaryBoost: 20,  secondaryBoost: 8,   img: 'Images/調味料.png' },
};

const INGREDIENT_ORDER = ['chicken', 'water', 'aromatics', 'seasoning'];

function computeIngredientsFromQuote(quote) {
    const primaryKey   = QUADRANT_TO_INGREDIENT[quote.quadrant];
    const secondaryKey = QUADRANT_TO_INGREDIENT[quote.quadrantSecondary];

    return INGREDIENT_ORDER.map(key => {
        const spec = INGREDIENT_SPEC[key];
        let amount = spec.base;
        if (key === primaryKey)   amount += spec.primaryBoost;
        if (key === secondaryKey) amount += spec.secondaryBoost;
        return {
            name: spec.name,
            amount: `${amount}${spec.unit}`,
            img: spec.img,
        };
    });
}

// ========== 熬製五步驟（純鍵盤互動：空白鍵；幾何圖形佔位） ==========
// 之後實際出圖時，把 setup 函式內的 div / 邊框換成圖檔即可，邏輯都不需要動
const COOKING_STEPS = [
    { title: '剁碎食材',  hint: '按一下空白鍵，把當前的食材剁好',                type: 'chop'   },
    { title: '加水',      hint: '長按空白鍵注水',                                 type: 'water'  },
    { title: '開火',      hint: '指標移動到最佳火候時，按空白鍵開火',             type: 'fire'   },
    { title: '撈去浮沫',  hint: '勺子轉到浮沫上時，按空白鍵把它撈起',            type: 'skim'   },
    { title: '撒調味料',  hint: '依序撒下三種調味料，按空白鍵撒下',              type: 'season' },
];

// Step 1 食材順序（之後可以改成從 quiz 結果動態決定）
// raw = 原始食材；chopped = 剁碎後的版本，按下空白鍵時 swap 圖片
const STEP1_INGREDIENTS = [
    { label: '雞肉', raw: 'Images/雞.png', chopped: 'Images/切了的雞.png', sizeClass: 'chop-shape--chicken' },
    { label: '葱',   raw: 'Images/葱.png', chopped: 'Images/切了的葱.png' },
    { label: '薑',   raw: 'Images/薑.png', chopped: 'Images/切了的薑.png', sizeClass: 'chop-shape--ginger' },
    { label: '蒜',   raw: 'Images/蒜.png', chopped: 'Images/切了的蒜.png', sizeClass: 'chop-shape--garlic' },
];

// Step 2 加水
const STEP2_FILL_MS        = 2000;   // 0 → 100% 全長按時間（10 張 frame，平均每張 200ms）
const STEP2_TARGET_LEVEL   = 0.7;    // perfect 水位（對齊 frame 07 頂部，正好填到那條線）
const STEP2_PERFECT_TOL    = 0.05;   // perfect 區 [0.65, 0.75]：frame 07 中段 → frame 08 中段
const STEP2_OKAY_FLOOR     = 0.45;
const STEP2_OVERFLOW_LEVEL = 0.85;   // 超過 → 溢出來，判定 fail
// 「適量」虛線在容器裡的視覺 % — 跟 STEP2_TARGET_LEVEL 不一樣，因為鍋身 (object-fit: contain)
// 只佔 .water-jar 容器底部約 62%，line 要落在 frame 07 水面那條線才對得上
const STEP2_TARGET_LINE_PCT = 0.42;

// Step 3 開火（賽車起跑風格：指針自動往右跑，按空白鍵停下；perfect 區在 bar 中段）
const STEP3_SWEEP_MS     = 2400;   // 指針從左到右掃完整條的時間
const STEP3_PERFECT_MIN  = 0.70;
const STEP3_PERFECT_MAX  = 0.87;
const STEP3_OKAY_TOL     = 0.18;

// Step 4 撈浮沫
const STEP4_FOAM_COUNT      = 5;
const STEP4_SPOON_PERIOD_MS = 5400;   // 勺子繞一圈的時間（之前 3600，放慢比較好掌握）
const STEP4_HIT_RADIUS_PX   = 40;

// Step 5 撒調味料（鹽 → 米酒 → 胡椒，每樣按對應次數空白鍵）
// img = 平常的小 icon；shakeImg = 按下空白鍵時瓶子/罐子搖晃的姿態；particleImg = 撒下的顆粒/米酒
// 注：每樣 count 在進入 step 時隨機（1~3），避免每次玩同一組數字
const STEP5_POT_IMG = 'Images/差調味料的雞湯.png';
const STEP5_SEASONINGS = [
    { id: 'salt',   name: '鹽',   img: 'Images/鹽巴.png', shakeImg: 'Images/鹽胡椒撒.png', particleImg: 'Images/鹽胡椒掉落.png' },
    { id: 'wine',   name: '米酒', img: 'Images/米酒.png', shakeImg: 'Images/米酒撒.png',   particleImg: 'Images/米酒掉落.png', sprinklerSize: '130px' },
    { id: 'pepper', name: '胡椒', img: 'Images/胡椒.png', shakeImg: 'Images/鹽胡椒撒.png', particleImg: 'Images/鹽胡椒掉落.png' },
];
const STEP5_COUNT_MIN = 1;
const STEP5_COUNT_MAX = 3;

let cookingStepIndex = 0;
let cookingAdvancing = false;
let step2FinalFrameSrc = null;   // step 2 放鍵時最後停留的水位 frame，step 3 用

// 每換一個 step 就整個重置；集中管理 cleanup / timeouts，避免 ticker 殘留
let cookingState = { cleanups: [], timeouts: [] };

// 全域空白鍵排程：每個 step 設自己的 onDown / onUp
let cookingKey = { down: null, up: null, isDown: false };

function isCookingViewActive() {
    const v = document.getElementById('cooking-view');
    return !!(v && v.classList.contains('active'));
}

function cookingPress() {
    if (!isCookingViewActive() || cookingKey.isDown) return;
    cookingKey.isDown = true;
    if (cookingKey.down) cookingKey.down();
}
function cookingRelease() {
    if (!isCookingViewActive()) return;
    cookingKey.isDown = false;
    if (cookingKey.up) cookingKey.up();
}

document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat || !isCookingViewActive()) return;
    e.preventDefault();
    cookingPress();
});
document.addEventListener('keyup', (e) => {
    if (e.code !== 'Space' || !isCookingViewActive()) return;
    e.preventDefault();
    cookingRelease();
});

// 觸控（手機沒有空白鍵）：按住熬製頁任何地方 = 按住空白鍵；按鈕除外，「確定」照常點
// 桌機滑鼠一律略過：展場只認空白鍵，也避免按著空白鍵時點滑鼠把長按提早放掉
const cookingViewEl = document.getElementById('cooking-view');
const isTouchPointer = (e) => e.pointerType !== 'mouse';
cookingViewEl.addEventListener('pointerdown', (e) => { if (isTouchPointer(e) && !e.target.closest('button')) cookingPress(); });
cookingViewEl.addEventListener('pointerup', (e) => { if (isTouchPointer(e)) cookingRelease(); });
cookingViewEl.addEventListener('pointercancel', (e) => { if (isTouchPointer(e)) cookingRelease(); });
cookingViewEl.addEventListener('contextmenu', (e) => e.preventDefault()); // 長按不跳系統選單

// 觸控裝置的提示文字：把「空白鍵」換成「畫面」
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
function keyHint(text) {
    if (!IS_TOUCH) return text;
    return text.replace('長按空白鍵', '長按畫面')
               .replace('按一下空白鍵', '點一下畫面')
               .replace('按空白鍵', '點畫面')
               .replace('用空白鍵', '點按畫面');
}

const COOKED_ONCE_KEY = 'chickensoup_cooked_once';
let hasCookedThisSession = false;

function hasPlayedCooking() {
    if (CONFIG.useNFC) return hasCookedThisSession;
    if (hasCookedThisSession) return true;
    try { return localStorage.getItem(COOKED_ONCE_KEY) === '1'; } catch (e) { return false; }
}

function markCookingCompleted() {
    hasCookedThisSession = true;
    if (!CONFIG.useNFC) {
        try { localStorage.setItem(COOKED_ONCE_KEY, '1'); } catch (e) {}
    }
}

window.goToCooking = function() {
    cookingStepIndex = 0;
    cookingAdvancing = false;
    step2FinalFrameSrc = null;
    clearCookingState();
    buildCookingProgressBoxes();
    showView('cooking-view');
    // 進熬製頁不直接跑 step 0，先給觀眾看「接下來請用空白鍵互動」的提示
    // 按一下空白鍵才正式開始；玩過一次再回來則提供跳過或重玩的選擇
    showCookingIntro();
};

// 熬製前的提示畫面：藏掉鍋子舞台 + 下方進度條，露提示文字 + 按鈕
// 第一次：空白鍵說明 + 「確定」；玩過一次：可選「再熬一次」或「直接跳過」到成品頁
function showCookingIntro(forceSpacebarIntro = false) {
    const cookingView = document.getElementById('cooking-view');
    const titleEl   = document.getElementById('cooking-step-title');
    const hintEl    = document.getElementById('cooking-hint');
    const hintWrap  = document.getElementById('cooking-hint-wrap');
    const kwEl      = document.getElementById('cooking-keyword');
    const stage     = document.getElementById('cooking-stage');
    const ctrls     = document.getElementById('cooking-controls');
    const progress  = document.getElementById('cooking-progress-boxes');
    const stepProg  = document.getElementById('cooking-step-progress');
    const canSkip   = !forceSpacebarIntro && hasPlayedCooking();

    if (cookingView) cookingView.classList.add('is-cooking-intro');

    // intro 期間藏掉鍋子舞台 + 下方進度條 + 上方步驟編號（還沒進到步驟，先別暴雷）
    // 用 display:none 把佔位也收掉，避免空白鍵圖被推到下方
    if (stage)    stage.style.display    = 'none';
    if (progress) progress.style.display = 'none';
    if (stepProg) stepProg.style.display = 'none';

    // 視覺順序：小副標 → 大標
    // DOM 自然順序是 title 先 hint(wrap) 後，這裡暫時把 wrap 移到 title 前面
    const parent = titleEl && titleEl.parentNode;
    if (parent && hintWrap && hintWrap.parentNode === parent) {
        parent.insertBefore(hintWrap, titleEl);
    }

    // intro 不需要 keyword 區塊，整個收掉避免留白
    if (kwEl)    { kwEl.textContent = ''; kwEl.style.opacity = 0; kwEl.style.display = 'none'; }

    let introImg = document.getElementById('cooking-intro-img');
    if (canSkip) {
        if (introImg) { introImg.remove(); introImg = null; }
        if (hintEl)  hintEl.textContent  = '你已經熬過一次了';
        if (titleEl) {
            titleEl.textContent = '這次要再熬一次嗎？';
            titleEl.style.marginBottom = '0';
        }
    } else {
        if (hintEl)  hintEl.textContent  = '接下來';
        if (titleEl) {
            titleEl.textContent = keyHint('請用空白鍵進行互動');
            titleEl.style.marginBottom = '2.5rem';
        }
        // 空白鍵示意圖（只在 intro 顯示，按確定後移除；觸控裝置沒有鍵盤就不放）
        if (!IS_TOUCH && !introImg && ctrls && ctrls.parentNode) {
            introImg = document.createElement('img');
            introImg.id = 'cooking-intro-img';
            introImg.src = 'Images/空白鍵.png';
            introImg.alt = '';
            introImg.style.cssText = 'display: block; margin: 0 auto; width: 220px; height: auto;';
            ctrls.parentNode.insertBefore(introImg, ctrls);
        } else if (introImg) {
            introImg.style.display = 'block';
        }
    }

    const cleanupIntro = () => {
        cookingKey.down = null;
        if (cookingView) cookingView.classList.remove('is-cooking-intro');
        // 移除空白鍵示意圖
        const img = document.getElementById('cooking-intro-img');
        if (img) img.remove();
        // 還原 DOM 順序，title 回到 hint(wrap) 前面（讓 step 0 顯示正常的大標→小提示）
        if (parent && titleEl && hintWrap) parent.insertBefore(titleEl, hintWrap);
        // 還原 intro 期間蓋掉的 inline 樣式
        if (titleEl) titleEl.style.marginBottom = '';
        if (kwEl)    kwEl.style.display = '';
        // 還原舞台 + 進度條 + 步驟編號（renderCookingStep 會重設文字）
        if (stage)    stage.style.display    = '';
        if (progress) progress.style.display = '';
        if (stepProg) stepProg.style.display = '';
    };

    let advanced = false;
    const advance = () => {
        if (advanced) return;
        advanced = true;
        cleanupIntro();
        renderCookingStep();
    };
    const skip = () => {
        if (advanced) return;
        advanced = true;
        clearCookingState();
        showSoupResult();
        // 等 showView 的 300ms fade-out 結束、#cooking-view 隱藏後再還原 DOM，避免淡出期間閃出上一個步驟的舞台與進度條
        setTimeout(() => {
            if (!cookingView || !cookingView.classList.contains('active')) {
                cleanupIntro();
            }
        }, 350);
    };

    if (ctrls) {
        ctrls.innerHTML = '';
        if (canSkip) {
            const row = document.createElement('div');
            row.className = 'flex flex-row flex-wrap items-center justify-center gap-4';

            const playBtn = document.createElement('button');
            playBtn.className = 'primary-btn';
            playBtn.style.margin = '0';
            playBtn.textContent = '再熬一次';
            playBtn.addEventListener('click', () => {
                if (advanced) return;
                advanced = true;
                showCookingIntro(true);
            });

            const skipBtn = document.createElement('button');
            skipBtn.className = 'primary-btn btn-solid';
            skipBtn.style.margin = '0';
            skipBtn.textContent = '直接跳過';
            skipBtn.addEventListener('click', skip);

            row.appendChild(playBtn);
            row.appendChild(skipBtn);
            ctrls.appendChild(row);
        } else {
            const btn = document.createElement('button');
            btn.className = 'primary-btn';   // 預設 border 樣式，hover 才填黑
            btn.style.margin = '0';
            btn.textContent = '確定';
            btn.addEventListener('click', advance);
            ctrls.appendChild(btn);
        }
    }

    // 第一次可用空白鍵直接開始；玩過一次時停用空白鍵捷徑，避免誤觸跳過選擇
    cookingKey.down = canSkip ? null : advance;

    gsap.fromTo([hintEl, titleEl, !canSkip ? introImg : null, ctrls].filter(Boolean),
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', stagger: 0.1 }
    );
}

function clearCookingState() {
    if (cookingState.cleanups) cookingState.cleanups.forEach(fn => { try { fn(); } catch (e) {} });
    if (cookingState.timeouts) cookingState.timeouts.forEach(clearTimeout);
    cookingState = { cleanups: [], timeouts: [] };
    cookingKey.down = null;
    cookingKey.up   = null;
    cookingKey.isDown = false;
}

function scheduleCookingTimeout(fn, ms) {
    const id = setTimeout(fn, ms);
    cookingState.timeouts.push(id);
    return id;
}

function registerCookingCleanup(fn) {
    cookingState.cleanups.push(fn);
}

function buildCookingProgressBoxes() {
    // 一條長條的結構寫死在 index.html，這裡只負責把 fill / icon 重設到起點
    const fill = document.querySelector('#cooking-progress-boxes .cooking-progress-fill');
    const icon = document.querySelector('#cooking-progress-boxes .cooking-progress-icon');
    if (fill) fill.style.width = '0%';
    if (icon) icon.style.left  = '0%';
}

// 整體進度 = (已完成 step + 當前 step 內 fraction) / 總 step 數
// 每個 step 各佔總長的 1/5，跑完 5 次填滿整條；icon 跟著前緣走
function updateCookingBoxFill(step, fraction) {
    const fill = document.querySelector('#cooking-progress-boxes .cooking-progress-fill');
    const icon = document.querySelector('#cooking-progress-boxes .cooking-progress-icon');
    if (!fill) return;
    const total = COOKING_STEPS.length;
    const f = Math.min(1, Math.max(0, fraction));
    const pct = ((step + f) / total) * 100;
    fill.style.width = pct + '%';
    if (icon) icon.style.left = pct + '%';
}

function renderCookingStep() {
    const step = COOKING_STEPS[cookingStepIndex];
    if (!step) return;

    const titleEl    = document.getElementById('cooking-step-title');
    const hintEl     = document.getElementById('cooking-hint');
    const kwEl       = document.getElementById('cooking-keyword');
    const stage      = document.getElementById('cooking-stage');
    const ctrls      = document.getElementById('cooking-controls');
    const progressEl = document.getElementById('cooking-step-progress');

    titleEl.textContent = step.title;
    if (hintEl) hintEl.textContent = keyHint(step.hint);
    if (progressEl) {
        progressEl.textContent = `${cookingStepIndex + 1} / ${COOKING_STEPS.length}`;
        progressEl.style.visibility = 'visible';
    }
    if (kwEl)  { kwEl.textContent = ''; kwEl.className = 'mb-4'; kwEl.style.opacity = 0; }
    if (ctrls) ctrls.innerHTML = '';
    if (stage) stage.innerHTML = '';

    clearCookingState();
    updateCookingBoxFill(cookingStepIndex, 0);

    gsap.fromTo(titleEl,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }
    );

    switch (step.type) {
        case 'chop':   setupStep1Chop();   break;
        case 'water':  setupStep2Water();  break;
        case 'fire':   setupStep3Fire();   break;
        case 'skim':   setupStep4Skim();   break;
        case 'season': setupStep5Season(); break;
    }
}

function advanceCookingStep() {
    if (cookingAdvancing) return;
    cookingAdvancing = true;
    updateCookingBoxFill(cookingStepIndex, 1);

    setTimeout(() => {
        cookingStepIndex++;
        cookingAdvancing = false;
        if (cookingStepIndex >= COOKING_STEPS.length) {
            markCookingCompleted();
            clearCookingState();
            showSoupResult();
        } else {
            renderCookingStep();
        }
    }, 700);
}

// 顯示 / 隱藏遊戲回饋（複用 cooking-keyword 的位置）
function showCookingFeedback(text, level) {
    const kwEl = document.getElementById('cooking-keyword');
    if (!kwEl) return;
    kwEl.textContent = text;
    kwEl.className = 'cooking-feedback fb-' + level;
    gsap.killTweensOf(kwEl);
    gsap.fromTo(kwEl,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }
    );
}

// ============= STEP 1: 剁碎食材 =============
// 4 個食材並排：active 的有 highlight，左邊已切的會留著（看到剁碎成品）。按一下空白鍵 → 砍當前 → 移到下一個
function setupStep1Chop() {
    const stage = document.getElementById('cooking-stage');
    stage.style.cssText = 'position: relative; margin: 0 auto; width: min(800px, 92vw); height: 240px; display: flex; align-items: center; justify-content: center; gap: 1.8rem;';

    // 手機一次只放一個食材（.current，CSS 藏其他的），切完停一下看成品再換下一個；桌面 .current 沒有樣式
    const ONE_AT_A_TIME = matchMedia('(max-width: 767px)').matches;

    const boxes = [];
    STEP1_INGREDIENTS.forEach((ing, i) => {
        const box = document.createElement('div');
        box.className = 'chop-ingredient' + (i === 0 ? ' active current' : '');
        box.innerHTML = `
            <img class="chop-shape${ing.sizeClass ? ' ' + ing.sizeClass : ''}" src="${ing.raw}" data-chopped="${ing.chopped}" alt="${ing.label}">
            <div class="chop-label">${ing.label}</div>
        `;
        stage.appendChild(box);
        boxes.push(box);
        gsap.fromTo(box,
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 0.4, delay: 0.1 + i * 0.1, ease: 'power2.out' }
        );
    });

    let chopIdx = 0;
    let isChopping = false;
    cookingKey.down = () => {
        if (isChopping) return;
        if (chopIdx >= STEP1_INGREDIENTS.length) return;
        isChopping = true;
        const box = boxes[chopIdx];
        const shape = box.querySelector('.chop-shape');
        const localIdx = chopIdx;

        const knife = document.createElement('img');
        knife.className = 'chop-knife';
        knife.src = 'Images/菜刀.png';
        knife.alt = '';
        box.appendChild(knife);
        gsap.set(knife, { xPercent: -50, x: 0 });
        gsap.fromTo(knife,
            { y: -110, opacity: 1 },
            { y: 10, duration: 0.14, ease: 'power3.in',
              onComplete: () => {
                  // 砍下去的瞬間：swap 圖、把 active 從當前換到下一個
                  if (shape && shape.dataset.chopped) shape.src = shape.dataset.chopped;
                  shape.classList.add('chopped');
                  box.classList.remove('active');
                  const next = boxes[localIdx + 1];
                  if (next) next.classList.add('active');

                  gsap.to(knife, { y: -130, opacity: 0, duration: 0.2, ease: 'power2.out',
                      onComplete: () => {
                          knife.remove();
                          gsap.delayedCall(ONE_AT_A_TIME ? 0.35 : 0, () => {
                              if (ONE_AT_A_TIME && next) {
                                  box.classList.remove('current');
                                  next.classList.add('current');
                                  gsap.fromTo(next, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' });
                              }
                              isChopping = false;
                          });
                      }
                  });
                  gsap.fromTo(box, { x: -3 }, { x: 3, duration: 0.05, repeat: 3, yoyo: true, clearProps: 'x' });
              }
            }
        );

        chopIdx++;
        updateCookingBoxFill(cookingStepIndex, chopIdx / STEP1_INGREDIENTS.length);
        if (chopIdx >= STEP1_INGREDIENTS.length) {
            scheduleCookingTimeout(advanceCookingStep, 800);
        }
    };
}

// ============= STEP 2: 加水 =============
// 鍋子 PNG 在前 + 黑色水填在鍋子後面。長按空白鍵 → 水位往上長。放開 → 評分（perfect / 還好 / 不夠水）
function setupStep2Water() {
    const stage = document.getElementById('cooking-stage');
    stage.style.cssText = 'position: relative; margin: 0 auto; width: 360px; height: 220px;';

    // 10 張水位 frame（鍋子01 = 10%、鍋子10 = 100%），用 frame swap 取代 clip-path
    // 不再追求 smooth，每張停 ~500ms，看起來會像水一格一格地長上來
    const fillFrames = Array.from({ length: 10 }, (_, i) =>
        `Images/鍋子${String(i + 1).padStart(2, '0')}.png`
    );
    // 預載，避免換 src 時白閃
    fillFrames.forEach(src => { const im = new Image(); im.src = src; });

    const jar = document.createElement('div');
    jar.className = 'water-jar';
    jar.innerHTML = `
        <img class="water-fill-img" src="${fillFrames[0]}" alt="">
        <img class="water-pot-img" src="Images/鍋子.png" alt="">
        <div class="water-target-line" style="bottom: ${STEP2_TARGET_LINE_PCT * 100}%;"></div>
        <span class="water-lvl-label" style="bottom: ${STEP2_TARGET_LINE_PCT * 100}%;">適量</span>
    `;
    stage.appendChild(jar);
    const fillEl = jar.querySelector('.water-fill-img');

    // level 0 → 不顯示 fill；level (0, 0.1] → frame 01；level (0.9, 1] → frame 10
    let currentFrame = -1;
    const setWaterLevel = (lvl) => {
        const v = Math.min(1, Math.max(0, lvl));
        const frameIdx = v <= 0 ? 0 : Math.min(10, Math.ceil(v * 10));
        if (frameIdx === currentFrame) return;
        currentFrame = frameIdx;
        if (frameIdx === 0) {
            fillEl.style.visibility = 'hidden';
        } else {
            fillEl.style.visibility = '';
            fillEl.src = fillFrames[frameIdx - 1];
        }
    };
    setWaterLevel(0);

    let level = 0;
    let pressStart = 0;
    let timerId = null;
    let done = false;

    const stopFill = () => { if (timerId) { clearInterval(timerId); timerId = null; } };
    registerCookingCleanup(stopFill);

    cookingKey.down = () => {
        if (done) return;
        pressStart = performance.now();
        stopFill();
        timerId = setInterval(() => {
            const elapsed = performance.now() - pressStart;
            const cur = Math.min(1, level + elapsed / STEP2_FILL_MS);
            setWaterLevel(cur);
            if (cur >= 1) stopFill();
        }, 16);
    };
    cookingKey.up = () => {
        if (done || pressStart === 0) return;
        const elapsed = performance.now() - pressStart;
        level = Math.min(1, level + elapsed / STEP2_FILL_MS);
        stopFill();
        // 記住最後停留的水位 frame，讓 step 3 的鍋子跟著顯示
        const fi = level <= 0 ? 0 : Math.min(10, Math.ceil(level * 10));
        step2FinalFrameSrc = fi > 0 ? fillFrames[fi - 1] : fillFrames[0];
        done = true;

        let label, lvKind;
        if      (level >= STEP2_OVERFLOW_LEVEL) { label = '太多了'; lvKind = 'fail';    }
        else if (level > 0.75)                  { label = '有點多'; lvKind = 'okay';    }  // frame 08+
        else if (level > 0.6)                   { label = '剛剛好'; lvKind = 'perfect'; }  // frame 07（起點 0.6）
        else if (level >= STEP2_OKAY_FLOOR)     { label = '有點少'; lvKind = 'okay';    }  // frame 05–06
        else                                    { label = '太少了'; lvKind = 'fail';    }

        showCookingFeedback(label, lvKind);
        // 不再用 level 更新進度條（會看到 75% 卡一下才滿）
        // 進度條維持 0，advanceCookingStep 會直接拉到 1（從 0 → 滿，乾淨）
        scheduleCookingTimeout(advanceCookingStep, 1300);
    };
}

// ============= STEP 3: 開火（賽車起跑式）=============
// 橫向 bar + perfect 區間。指針自動從左掃到右，按一下空白鍵停下。
// 停在 perfect 區 = 火力剛好；其他位置就 perfect=否
function setupStep3Fire() {
    const stage = document.getElementById('cooking-stage');
    stage.style.cssText = 'position: relative; margin: -16px auto 0; width: min(460px, 92vw); display: flex; flex-direction: column; align-items: center; gap: 15px; padding: 0;';

    // 鍋子（step 2 完成則用水位 frame + 描邊疊合，否則 fallback 到靜態輪廓圖）
    const potWrap = document.createElement('div');
    potWrap.style.cssText = 'position: relative; width: 320px; max-width: 90%; height: 140px; flex-shrink: 0;';
    if (step2FinalFrameSrc) {
        const fillImg = document.createElement('img');
        fillImg.className = 'water-fill-img';
        fillImg.src = step2FinalFrameSrc;
        fillImg.alt = '';
        potWrap.appendChild(fillImg);
        const outlineImg = document.createElement('img');
        outlineImg.className = 'water-pot-img';
        outlineImg.src = 'Images/鍋子.png';
        outlineImg.alt = '';
        potWrap.appendChild(outlineImg);
    } else {
        const fallback = document.createElement('img');
        fallback.src = 'Images/開火鍋子.png';
        fallback.alt = '';
        fallback.style.cssText = 'width: 100%; height: 100%; object-fit: contain;';
        potWrap.appendChild(fallback);
    }
    stage.appendChild(potWrap);

    // 5 個火圖示（鍋子正下方，預設半透明，結果後從中心向外點亮）
    const fireRow = document.createElement('div');
    fireRow.className = 'fire-icons-row';
    const fireEls = [1, 2, 3, 4, 5].map(n => {
        const img = document.createElement('img');
        img.src = `Images/火0${n}.png`;
        img.alt = '';
        img.className = 'fire-icon';
        fireRow.appendChild(img);
        return img;
    });
    stage.appendChild(fireRow);

    // 橫向 bar
    const bar = document.createElement('div');
    bar.className = 'fire-bar';
    bar.innerHTML = `
        <div class="fire-perfect-zone"
             style="left: ${STEP3_PERFECT_MIN * 100}%; width: ${(STEP3_PERFECT_MAX - STEP3_PERFECT_MIN) * 100}%;"></div>
        <span class="fire-zone-label" style="left: ${(STEP3_PERFECT_MIN + STEP3_PERFECT_MAX) / 2 * 100}%;">最佳火候</span>
        <div class="fire-indicator"></div>
    `;
    stage.appendChild(bar);
    const indicator = bar.querySelector('.fire-indicator');

    let startTime = performance.now();
    let timerId = null;
    let done = false;
    let position = 0;

    const tick = () => {
        if (done) return;
        const elapsed = performance.now() - startTime;
        const phase = (elapsed / STEP3_SWEEP_MS) % 2;
        const visualPos = phase <= 1 ? phase : 2 - phase;
        position = visualPos;
        indicator.style.left = (visualPos * 100) + '%';
    };
    timerId = setInterval(tick, 16);
    registerCookingCleanup(() => { if (timerId) { clearInterval(timerId); timerId = null; } });

    cookingKey.down = () => {
        if (done) return;
        done = true;
        if (timerId) { clearInterval(timerId); timerId = null; }
        const level = position;

        const center = (STEP3_PERFECT_MIN + STEP3_PERFECT_MAX) / 2;
        let label, lvKind;
        if (level >= STEP3_PERFECT_MIN && level <= STEP3_PERFECT_MAX) { label = '火候正好';  lvKind = 'perfect'; }
        else if (Math.abs(level - center) <= STEP3_OKAY_TOL)          { label = '可以烹煮';  lvKind = 'okay';    }
        else if (level < STEP3_PERFECT_MIN)                            { label = '火太小';    lvKind = 'fail';    }
        else                                                            { label = '火太大';    lvKind = 'fail';    }

        // 點亮火圖示：perfect=5個、okay=中間3個、fail=中間1個，從中心向外漸入
        const litIndices = lvKind === 'perfect' ? [0,1,2,3,4]
                         : lvKind === 'okay'    ? [1,2,3]
                         :                        [2];
        fireEls.forEach((el, i) => {
            if (litIndices.includes(i)) {
                gsap.to(el, { opacity: 1, duration: 0.3, delay: Math.abs(i - 2) * 0.12, ease: 'power2.out' });
            }
        });

        showCookingFeedback(label, lvKind);
        scheduleCookingTimeout(advanceCookingStep, 1400);
    };
    cookingKey.up = null;
}

// ============= STEP 4: 撈去浮沫（俯視） =============
// 圓形鍋面 + 5 顆浮沫散落在勺子的 orbit 圓周上。勺子定速轉，按空白鍵時撈起最近的浮沫
function setupStep4Skim() {
    const stage = document.getElementById('cooking-stage');
    const POT = 320;
    stage.style.cssText = `position: relative; margin: 0 auto; margin-top: -40px; width: ${POT}px; height: ${POT}px;`;

    const pot = document.createElement('img');
    pot.src = 'Images/俯視雞湯.png';
    pot.alt = '';
    pot.className = 'pot-top';
    stage.appendChild(pot);

    const cx = POT / 2, cy = POT / 2;
    const orbitR = POT * 0.28;

    // 浮沫從頂部（-π/2）順時針等間距排列，01 在最頂
    const angles = Array.from({ length: STEP4_FOAM_COUNT }, (_, i) =>
        -Math.PI / 2 + (Math.PI * 2 / STEP4_FOAM_COUNT) * i
    );

    // 濾網圖的網面中心在圖寬 28%、圖高 63% 處（依顯示尺寸 124×82px 計算）
    const MESH_PX = 124 * 0.28;  // ≈ 35px，定位用的左偏移
    const MESH_PY = 82 * 0.63;   // ≈ 52px，定位用的上偏移
    // 圖中把柄方向約 -40°（右上），旋轉公式補上這個偏移讓把柄朝外
    const SPOON_ANGLE_OFFSET = 40;

    const foams = angles.map((a, i) => {
        const x = cx + Math.cos(a) * orbitR;
        const y = cy + Math.sin(a) * orbitR;
        const el = document.createElement('img');
        el.className = 'foam-mark';
        el.src = `Images/浮沫0${i + 1}.png`;
        el.alt = '';
        el.style.left = (x - 32) + 'px';
        el.style.top  = (y - 32) + 'px';
        stage.appendChild(el);
        gsap.fromTo(el,
            { opacity: 0, scale: 0 },
            { opacity: 1, scale: 1, duration: 0.4, delay: 0.1 + i * 0.06, ease: 'back.out(2)',
              onComplete: () => {
                gsap.to(el, {
                    x: (Math.random() - 0.5) * 16,
                    y: (Math.random() - 0.5) * 14,
                    duration: 1.2 + Math.random() * 0.8,
                    repeat: -1, yoyo: true, ease: 'sine.inOut',
                    delay: Math.random() * 0.6
                });
              }
            }
        );
        return { el, x, y, popped: false };
    });

    const spoon = document.createElement('img');
    spoon.src = 'Images/濾網.png';
    spoon.alt = '';
    spoon.className = 'pot-spoon';
    stage.appendChild(spoon);

    let stopped = false;
    const spoonStart = performance.now();
    let spoonX = cx, spoonY = cy - orbitR;

    const tick = () => {
        if (stopped) return;
        const elapsed = performance.now() - spoonStart;
        const angle = (elapsed % STEP4_SPOON_PERIOD_MS) / STEP4_SPOON_PERIOD_MS * Math.PI * 2 - Math.PI / 2;
        spoonX = cx + Math.cos(angle) * orbitR;
        spoonY = cy + Math.sin(angle) * orbitR;
        spoon.style.left = (spoonX - MESH_PX) + 'px';
        spoon.style.top  = (spoonY - MESH_PY) + 'px';
        spoon.style.transform = `rotate(${angle * 180 / Math.PI + SPOON_ANGLE_OFFSET}deg)`;
        // 勺子靠近浮沫時放大 1.1 倍提示「可以按了」；離開回 1.0
        foams.forEach(f => {
            if (f.popped) return;
            const hovered = Math.hypot(f.x - spoonX, f.y - spoonY) <= STEP4_HIT_RADIUS_PX;
            if (hovered !== f.hovered) {
                f.hovered = hovered;
                gsap.to(f.el, { scale: hovered ? 1.1 : 1, duration: 0.18, ease: 'power2.out', overwrite: false });
            }
        });
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    registerCookingCleanup(() => { stopped = true; });

    let popped = 0;
    cookingKey.down = () => {
        let nearest = null, nearestD = Infinity;
        foams.forEach(f => {
            if (f.popped) return;
            const d = Math.hypot(f.x - spoonX, f.y - spoonY);
            if (d < nearestD) { nearestD = d; nearest = f; }
        });
        if (!nearest || nearestD > STEP4_HIT_RADIUS_PX) return;
        nearest.popped = true;
        popped++;
        gsap.killTweensOf(nearest.el);
        gsap.to(nearest.el, {
            scale: 1.6, opacity: 0, duration: 0.3, ease: 'power2.out',
            onComplete: () => nearest.el.remove()
        });
        updateCookingBoxFill(cookingStepIndex, popped / STEP4_FOAM_COUNT);
        if (popped >= STEP4_FOAM_COUNT) scheduleCookingTimeout(advanceCookingStep, 500);
    };
}

// ============= STEP 5: 撒調味料（三種並排，依序撒）=============
// 鹽 / 米酒 / 胡椒 三個並排，active 的高亮，其餘淡化。
// 按空白鍵 → 撒下當前的，數字 - 1，到 0 切換 active 到下一個。
function setupStep5Season() {
    const stage = document.getElementById('cooking-stage');
    stage.style.cssText = 'position: relative; margin: -24px auto 0; width: min(700px, 92vw); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.5rem;';

    // 每次進場隨機決定每樣調味料要按幾次（1~3），避免每次玩同一組數字
    const randCount = () => STEP5_COUNT_MIN + Math.floor(Math.random() * (STEP5_COUNT_MAX - STEP5_COUNT_MIN + 1));
    const seasonings = STEP5_SEASONINGS.map(s => ({ ...s, count: randCount() }));

    const totalRequired = seasonings.reduce((sum, s) => sum + s.count, 0);
    let totalDone   = 0;
    let activeIdx   = 0;
    let isSprinkling = false;

    // 預載 shake / particle 圖，避免按下空白鍵時 src 切換閃一下
    seasonings.forEach(s => {
        [s.shakeImg, s.particleImg].forEach(src => {
            if (src) { const i = new Image(); i.src = src; }
        });
    });

    // 上方：鍋子大圖 + 鍋上的撒下動作（搖晃的瓶子 + 落下的顆粒）
    // 結構：
    //   .season-sprinkler  ← 鍋子上方的灑下區（瓶子按下空白鍵才出現、搖晃、消失）
    //     img.season-sprinkler-img  ← 一開始是 opacity:0；按下空白鍵 → 設 shake 圖 + 淡入 → 搖晃 → 淡出
    //   img  ← 鍋子大圖
    const pot = document.createElement('div');
    pot.className = 'season-pot';
    pot.innerHTML = `
        <div class="season-sprinkler">
            <img class="season-sprinkler-img" alt="撒下中">
        </div>
        <img class="season-pot-img" src="${STEP5_POT_IMG}" alt="鍋子">
    `;
    stage.appendChild(pot);
    const sprinkler    = pot.querySelector('.season-sprinkler');
    const sprinklerImg = pot.querySelector('.season-sprinkler-img');
    // 一開始隱藏（沒按空白鍵時，鍋子上方不顯示任何圖）
    sprinklerImg.style.opacity = '0';
    gsap.fromTo(pot,
        { opacity: 0, y: -8 },
        { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }
    );

    // 下方：三個調味料並排
    const row = document.createElement('div');
    row.className = 'season-row';
    stage.appendChild(row);

    const boxes = seasonings.map((s, i) => {
        const box = document.createElement('div');
        box.className = 'season-ingredient' + (i === 0 ? ' active' : '');
        const illust = s.img
            ? `<img class="season-illust" src="${s.img}" alt="${s.name}">`
            : `<div class="season-illust season-illust-placeholder" aria-label="${s.name} 插圖"></div>`;
        box.innerHTML = `
            ${illust}
            <div class="season-label">
                <span class="season-name">${s.name}</span>
                <span class="season-count" data-remaining="${s.count}">×${s.count}</span>
            </div>
        `;
        row.appendChild(box);
        gsap.fromTo(box,
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 0.4, delay: 0.1 + i * 0.1, ease: 'power2.out' }
        );
        return box;
    });

    // 顆粒從瓶子下方產生，往下落入鍋口（座標系是 sprinkler 容器本身）
    const emitParticles = (seasoning) => {
        if (!seasoning.particleImg || !sprinkler) return;
        const zRect = sprinkler.getBoundingClientRect();
        const centerX = zRect.width / 2;
        const n = 1 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) {
            const p = document.createElement('img');
            p.className = 'season-particle';
            p.src = seasoning.particleImg;
            // 粒子落在瓶子左側（瓶口朝左搖晃，顆粒從左邊出來）
            const spreadX = centerX - 50 + (Math.random() - 0.5) * 40;
            p.style.left = (spreadX - 9) + 'px';
            // 從瓶身底部開始落（灑落區高 110px，瓶子貼底，所以從 ~65px 處出發）
            p.style.top  = Math.max(0, zRect.height - 50) + 'px';
            sprinkler.appendChild(p);
            gsap.to(p, {
                y: 60 + Math.random() * 20,  // 落入鍋緣裡
                x: (Math.random() - 0.5) * 14,
                opacity: 0,
                duration: 0.65 + Math.random() * 0.2,
                ease: 'power1.in',
                onComplete: () => p.remove(),
            });
        }
    };

    cookingKey.down = () => {
        if (isSprinkling) return;
        if (activeIdx >= seasonings.length) return;
        isSprinkling = true;

        const s        = seasonings[activeIdx];
        const box      = boxes[activeIdx];
        const countEl  = box.querySelector('.season-count');
        const remaining = Math.max(0, parseInt(countEl.dataset.remaining, 10) - 1);
        countEl.dataset.remaining = remaining;
        countEl.textContent = '×' + remaining;
        totalDone++;

        // 鍋子上方：每次按下都是獨立一次顯示 — 設 src → 淡入 → 搖晃 → 淡出（下方 icon 不動）
        gsap.killTweensOf(sprinklerImg);
        if (s.shakeImg) sprinklerImg.src = s.shakeImg;
        // 米酒瓶比較高，sprinklerSize 讓動畫圖更大
        const szOverride = s.sprinklerSize || '72px';
        sprinklerImg.style.width  = szOverride;
        sprinklerImg.style.height = szOverride;
        gsap.set(sprinklerImg, { opacity: 1, rotation: -16 });
        gsap.to(sprinklerImg, {
            rotation: 16,
            duration: 0.07,
            yoyo: true,
            repeat: 5,
            onComplete: () => gsap.to(sprinklerImg, {
                rotation: 0,
                opacity: 0,
                duration: 0.18,
                ease: 'power2.out',
            }),
        });
        emitParticles(s);
        gsap.fromTo(countEl,
            { scale: 1.25 },
            { scale: 1, duration: 0.2, ease: 'power2.out' }
        );

        updateCookingBoxFill(cookingStepIndex, totalDone / totalRequired);

        if (remaining <= 0) {
            box.classList.remove('active');
            box.classList.add('done');
            const next = boxes[activeIdx + 1];
            activeIdx++;
            scheduleCookingTimeout(() => {
                isSprinkling = false;
                if (next) {
                    next.classList.add('active');
                    // 下一次按空白鍵時才會出現新瓶子（initial 是隱藏），這裡不必預設 src
                } else {
                    scheduleCookingTimeout(advanceCookingStep, 400);
                }
            }, 250);
        } else {
            scheduleCookingTimeout(() => { isSprinkling = false; }, 90);
        }
    };
}

// ========== NFC hold 揭曉（掃描對應瓶子需 hold 5 秒才揭曉）==========
const REVEAL_HOLD_MS = 5000;
let revealHoldMatchedUID = null;
let revealHoldMode       = null;  // 'scan' | 'panel'
let revealHoldStartTime  = 0;
let revealHoldAccum      = 0;
let revealHoldTicker     = null;

function showRevealHoldUI(mode) {
    const id = mode === 'panel' ? 'quote-panel-reveal-hold' : 'scan-reveal-hold';
    const el = document.getElementById(id);
    if (el) el.style.display = '';
}

function hideRevealHoldUI() {
    ['scan-reveal-hold', 'quote-panel-reveal-hold'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
        const fill = el && el.querySelector('.reveal-hold-fill');
        if (fill) fill.style.width = '0%';
    });
}

function updateRevealHoldUI(fraction) {
    ['scan-reveal-hold', 'quote-panel-reveal-hold'].forEach(id => {
        const el = document.getElementById(id);
        if (!el || el.style.display === 'none') return;
        const fill = el.querySelector('.reveal-hold-fill');
        if (fill) fill.style.width = (Math.min(1, fraction) * 100) + '%';
    });
}

function clearRevealHold() {
    if (revealHoldTicker) { clearInterval(revealHoldTicker); revealHoldTicker = null; }
    revealHoldMatchedUID = null;
    revealHoldMode = null;
    revealHoldAccum = 0;
    hideRevealHoldUI();
    // 也把燈條進度歸零（但不切模式，保留 await_scan 等前端決定）
    sendLedProgress(0);
}

// ========== ESP 燈條控制：透過 WebSocket 推狀態 / hold 進度 ==========
// 狀態：idle（白色呼吸）、await_scan（琥珀、隨進度變亮）、revealed（穩定白光）
function sendLedMode(mode) {
    if (!window.nfcManager || !window.nfcManager.ws || !window.nfcManager.isConnected) return;
    try {
        window.nfcManager.ws.send(JSON.stringify({ type: 'led_mode', mode }));
    } catch (e) {}
}

// 進度 0~1，推得太頻繁會塞爆 WS → 最多每 100ms 送一次
let _lastLedProgressSend = 0;
let _lastLedProgressValue = -1;
function sendLedProgress(value) {
    if (!window.nfcManager || !window.nfcManager.ws || !window.nfcManager.isConnected) return;
    const now = performance.now();
    // 極端值（0 / 1）或距上次 >=100ms 且數值有變化才送
    if (value !== 0 && value !== 1 &&
        (now - _lastLedProgressSend < 100 || Math.abs(value - _lastLedProgressValue) < 0.02)) {
        return;
    }
    _lastLedProgressSend = now;
    _lastLedProgressValue = value;
    try {
        window.nfcManager.ws.send(JSON.stringify({ type: 'led_progress', value }));
    } catch (e) {}
}
window.sendLedMode = sendLedMode;
window.sendLedProgress = sendLedProgress;

// 由 nfc.js 在掃到「對應正確瓶子」時呼叫；mode: 'scan' | 'panel' | 'ai'
// 'ai' mode：在 chat-result-view 揭曉 AI 雞湯，hold 滿 5 秒呼叫 revealChatQuote
window.startRevealHold = function(uid, mode) {
    // 如果已在 hold 同一張卡 → 忽略（避免重複）
    if (revealHoldTicker && revealHoldMatchedUID === uid && revealHoldMode === mode) return;

    // 若換卡或換模式 → 重置累積
    if (revealHoldMatchedUID !== uid || revealHoldMode !== mode) {
        revealHoldAccum = 0;
    }

    revealHoldMatchedUID = uid;
    revealHoldMode = mode;
    revealHoldStartTime = performance.now();
    showRevealHoldUI(mode);
    updateRevealHoldUI(revealHoldAccum / REVEAL_HOLD_MS);

    if (revealHoldTicker) clearInterval(revealHoldTicker);
    revealHoldTicker = setInterval(() => {
        const elapsed = performance.now() - revealHoldStartTime;
        const total = Math.min(revealHoldAccum + elapsed, REVEAL_HOLD_MS);
        const frac = total / REVEAL_HOLD_MS;
        updateRevealHoldUI(frac);
        sendLedProgress(frac);  // 推給 ESP 讓琥珀燈跟著變亮

        if (total >= REVEAL_HOLD_MS) {
            clearInterval(revealHoldTicker); revealHoldTicker = null;
            const doReveal = mode === 'panel' ? window.revealQuoteInPanel
                           : mode === 'ai'    ? window.revealChatQuote
                           :                    window.revealQuote;
            revealHoldMatchedUID = null;
            revealHoldMode = null;
            revealHoldAccum = 0;
            hideRevealHoldUI();
            sendLedProgress(1);          // 滿進度
            if (typeof doReveal === 'function') doReveal();
        }
    }, 50);
};

window.cancelRevealHold = clearRevealHold;

// NFC 卡離開：暫停 hold（保留累積進度，給觀眾重放繼續）
window.onNfcHoldEnd = function() {
    if (!revealHoldTicker) return;
    const elapsed = performance.now() - revealHoldStartTime;
    revealHoldAccum = Math.min(revealHoldAccum + elapsed, REVEAL_HOLD_MS - 1);
    clearInterval(revealHoldTicker); revealHoldTicker = null;
    // 燈條回到「等待中」的暗呼吸（不會掉到 idle 白色，因為 led_mode 還是 await_scan）
    sendLedProgress(0);
};

// 熬製已改為純 UI；NFC hold_start 目前只保留作為相容 hook，不做事
window.onNfcHoldStart = function() {};

// ========== 雞湯成品（共用：雞湯王可切換成「差最後一步」掃描提示；雞湯學徒展示 AI 取名後直接進揭曉） ==========
let soupViewMode = 'soup'; // 'soup' | 'scan'
let soupSource = 'king';   // 'king' | 'apprentice'

function resetSoupViewNodes() {
    const nodes = ['soup-top-label', 'soup-name', 'soup-desc', 'soup-btn']
        .map(id => document.getElementById(id))
        .filter(Boolean);
    gsap.set(nodes, { clearProps: 'opacity,transform' });
}

function showSoupResult() {
    if (!finalQuizResult) return;
    soupSource = 'king';
    soupViewMode = 'soup';
    window.soupViewMode = soupViewMode;
    resetSoupViewNodes();
    renderSoupView();
    showView('soup-result-view');
}

function showChatSoupResult() {
    if (!chatAIResult) return;
    soupSource = 'apprentice';
    soupViewMode = 'soup';
    window.soupViewMode = soupViewMode;
    resetSoupViewNodes();
    renderSoupView();
    showView('soup-result-view');
}

function renderSoupView() {
    const topEl   = document.getElementById('soup-top-label');
    const nameEl  = document.getElementById('soup-name');
    const descEl  = document.getElementById('soup-desc');
    const btn     = document.getElementById('soup-btn');

    if (soupSource === 'apprentice') {
        if (!chatAIResult) return;
        topEl.textContent = '你得到了一鍋';
        topEl.style.display = '';
        nameEl.textContent = chatAIResult.soupName || '為你現熬的雞湯';
        descEl.textContent = '';
        descEl.style.display = 'none';
        btn.textContent = '下一步';
        btn.style.display = '';
        btn.disabled = false;
        return;
    }

    if (!finalQuizResult) return;
    const q = finalQuizResult.quote;
    const soupName = q.soupName || `#${q.number} 雞湯`;

    if (soupViewMode === 'soup') {
        topEl.textContent = '你得到了一鍋';
        topEl.style.display = '';
        nameEl.textContent = soupName;
        if (q.soupDesc) {
            descEl.textContent = q.soupDesc;
            descEl.style.display = '';
        } else {
            descEl.textContent = '';
            descEl.style.display = 'none';
        }
        btn.textContent = '下一步';
        btn.style.display = '';
        btn.disabled = false;
    } else {
        // scan 模式：差最後一步（沒按鈕，等觀眾實體掃描對應編號 NFC）
        topEl.textContent = '';
        topEl.style.display = 'none';
        nameEl.textContent = '差最後一步了！';
        descEl.innerHTML = `請拿右邊#${q.number}瓶子掃描裝置以接住萃取後的<strong>${soupName}</strong>`;
        descEl.style.display = '';
        btn.style.display = 'none';
    }
}

// 成品頁按鈕動作：雞湯學徒直接進揭曉頁；雞湯王第一次點切掃描提示、線上模式直接揭曉原句
window.advanceFromSoup = function() {
    if (soupSource === 'apprentice') {
        document.getElementById('soup-btn').disabled = true;
        showChatResult(!CONFIG.useNFC);
        return;
    }
    // 按鈕模式：沒有瓶子可掃，跳過「差最後一步」直接揭曉原句（disabled 防連點重播）
    if (!CONFIG.useNFC) {
        document.getElementById('soup-btn').disabled = true;
        revealQuote();
        return;
    }
    if (soupViewMode === 'soup') {
        // 替換內容：fade out → 切模式 → fade in
        const nodes = ['soup-top-label', 'soup-name', 'soup-desc', 'soup-btn']
            .map(id => document.getElementById(id));
        gsap.to(nodes, {
            opacity: 0, duration: 0.35, ease: 'power2.in',
            onComplete: () => {
                soupViewMode = 'scan';
                window.soupViewMode = soupViewMode;
                renderSoupView();
                // 進入「掃描」階段 → 燈條換琥珀、從最暗開始
                sendLedMode('await_scan');
                sendLedProgress(0);
                gsap.fromTo(nodes,
                    { opacity: 0, y: 10 },
                    { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out', stagger: 0.08 }
                );
            }
        });
    } else {
        // scan 模式：揭曉原句
        revealQuote();
    }
};

// 建立 quotes list
let allQuotes = [];
let selectedQuoteNumber = null;

// 書本頁碼：第 1 句在 P10，每句 1 頁，每 50 句後有 2 頁其他內容
function getQuotePage(quoteNumber) {
    const gaps = Math.floor((quoteNumber - 1) / 50) * 2;
    return 9 + quoteNumber + gaps;
}

async function buildQuotesList(highlightNumber) {
    if (allQuotes.length === 0) {
        const res = await fetch('data/quotes-selected.json');
        allQuotes = await res.json();
    }

    selectedQuoteNumber = highlightNumber;
    const container = document.getElementById('quotes-list');
    container.innerHTML = '';

    allQuotes.forEach(q => {
        const item = document.createElement('div');
        item.className = 'flex items-baseline gap-4 px-2 py-2 border-t border-black cursor-pointer last:border-b';
        item.id = `quote-item-${q.number}`;
        const pageNumber = getQuotePage(q.number);
        item.innerHTML = `
            <span class="en flex-shrink-0 text-lg tracking-tight" style="width: 3.5rem;">#${q.number}</span>
            <span class="flex-1 flex flex-col">
                <span class="text-lg leading-relaxed">${q.translation}</span>
                <span class="quote-page en text-lg text-right tracking-tight">P${pageNumber}</span>
            </span>
        `;

        item.addEventListener('click', () => openQuotePanel(q));

        container.appendChild(item);
    });

    // 每個 list item scroll into view 才 fade in（一條條進場）
    initQuotesScrollAnim(Array.from(container.children));

    // scroll 到抽中的那句，並閃爍提示
    if (highlightNumber) {
        setTimeout(() => {
            const target = document.getElementById(`quote-item-${highlightNumber}`);
            const scrollParent = document.querySelector('#info-pane-quotes').parentElement;
            if (target && scrollParent) {
                // 對齊到 quotes 按鈕那一行的高度
                const navBtn = document.getElementById('tab-btn-quotes');
                const navTop = navBtn ? navBtn.getBoundingClientRect().top - scrollParent.getBoundingClientRect().top : 96;
                scrollParent.scrollTo({ top: target.offsetTop - navTop, behavior: 'smooth' });
                // 確保 item 可見後閃一下
                gsap.to(target, { opacity: 1, y: 0, duration: 0 });
                setTimeout(() => {
                    // 先設定黑底白字
                    gsap.set(target, { backgroundColor: '#000', color: '#fff' });
                    // 停留 1s 後 fade out
                    gsap.to(target, {
                        backgroundColor: 'transparent', color: '#000', duration: 0.6, ease: 'power2.out', delay: 1,
                        onComplete: () => { target.style.removeProperty('background-color'); target.style.removeProperty('color'); }
                    });
                }, 600);
            }
        }, 300);
    }
}

// Canvas particle 系統（支援多元素）
let particleCanvases = [];
let particleAnimFrame = null;

const FADE_ZONE = 30; // 邊緣淡出範圍（px）

function makeParticles(w, h) {
    const count = Math.floor((w * h) / 60);
    const fadeZone = Math.min(FADE_ZONE, w * 0.2, h * 0.4);

    const pts = Array.from({ length: count }, () => {
        const x = Math.random() * w;
        const y = Math.random() * h;
        // 距最近邊緣的距離，0=邊緣，1=內部
        const margin = Math.min(x, y, w - x, h - y);
        const edgeFactor = Math.min(margin / fadeZone, 1);
        const r = edgeFactor * 2.5 + 0.3 + Math.random() * 0.2;

        return {
            x, y, r,
            vx: (Math.random() - 0.5) * 0.3,
            vy: (Math.random() - 0.5) * 0.3,
        };
    });

    // 預先跑 120 幀
    for (let i = 0; i < 120; i++) {
        pts.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < 0 || p.x > w) p.vx *= -1;
            if (p.y < 0 || p.y > h) p.vy *= -1;
        });
    }

    return pts;
}

const PAD = 10; // 超出邊界的緩衝

function startParticles(elements) {
    stopParticles();

    const collected = [];

    elements.forEach(el => {
        const elRect = el.getBoundingClientRect();
        el.style.position = 'relative';

        // 每一行各自一個 canvas
        const range = document.createRange();
        range.selectNodeContents(el);
        const lineRects = Array.from(range.getClientRects());

        lineRects.forEach(lineRect => {
            const w = lineRect.width;
            const h = lineRect.height;
            const left = lineRect.left - elRect.left;
            const top  = lineRect.top  - elRect.top;

            const canvas = document.createElement('canvas');
            canvas.width  = w + PAD * 2;
            canvas.height = h + PAD * 2;
            canvas.style.cssText = `position:absolute;left:${left - PAD}px;top:${top - PAD}px;pointer-events:none;z-index:10;`;
            el.appendChild(canvas);

            collected.push({ canvas, particles: makeParticles(w, h), w, h });
        });
    });

    particleCanvases = collected;

    function draw() {
        particleCanvases.forEach(({ canvas, particles, w, h }) => {
            const ctx = canvas.getContext('2d');
            // 清除整個 canvas（padding 區透明）
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            // 灰底只填文字區
            ctx.fillStyle = '#f2f2f2';
            ctx.fillRect(PAD, PAD, w, h);
            // 黑色粒子（座標偏移 PAD）
            particles.forEach(p => {
                p.x += p.vx;
                p.y += p.vy;
                if (p.x < 0 || p.x > w) p.vx *= -1;
                if (p.y < 0 || p.y > h) p.vy *= -1;
                ctx.beginPath();
                ctx.arc(p.x + PAD, p.y + PAD, p.r, 0, Math.PI * 2);
                ctx.fillStyle = '#000';
                ctx.fill();
            });
        });
        particleAnimFrame = requestAnimationFrame(draw);
    }
    draw();
}

function stopParticles() {
    cancelAnimationFrame(particleAnimFrame);
    particleAnimFrame = null;
    particleCanvases.forEach(({ canvas }) => canvas.remove());
    particleCanvases = [];
}

// 開啟 slide panel
function openQuotePanel(quote) {
    window.currentOpenedQuoteNumber = quote.number;
    // 進入「掃描查脈絡」階段 → 燈條琥珀色，從最暗開始
    if (typeof sendLedMode === 'function') {
        sendLedMode('await_scan');
        sendLedProgress(0);
    }
    const panel = document.getElementById('quote-slide-panel');
    const nfcSection = document.getElementById('quote-panel-nfc');
    const revealSection = document.getElementById('quote-panel-reveal');

    const zhEl = document.getElementById('quote-panel-zh');
    const enEl = document.getElementById('quote-panel-en');

    // 填入文字
    nfcSection.classList.add('hidden');
    document.getElementById('quote-panel-number').textContent = `#${quote.number}`;
    zhEl.textContent = quote.textCN;
    enEl.textContent = quote.textEN;
    revealSection.classList.remove('hidden');

    // 立刻隱藏文字（避免閃爍），重置 hint
    zhEl.style.color = '#f2f2f2';
    enEl.style.color = '#f2f2f2';
    const hint = document.getElementById('quote-panel-hint');
    if (CONFIG.useNFC) {
        hint.style.opacity = '';
        hint.style.color = 'var(--gray-3)';
        hint.textContent = '雞湯的香味出來啦！';
    } else {
        hint.style.opacity = '';
        hint.style.color = '';
        hint.innerHTML = '<button class="primary-btn" onclick="this.disabled=true; revealQuoteInPanel()">打開這句雞湯</button>';
    }

    // 開啟 panel
    panel.classList.add('open');
    document.getElementById('quote-slide-backdrop').classList.add('open');

    // 立刻啟動粒子（canvas 位置相對父元素，不依賴 panel 位置）
    requestAnimationFrame(() => startParticles([zhEl, enEl]));
}

// 關閉 slide panel
function closeQuotePanel() {
    window.currentOpenedQuoteNumber = null;
    stopParticles();
    if (typeof window.cancelRevealHold === 'function') window.cancelRevealHold();
    // 離開「掃描查脈絡」 → 燈條回 idle 白色呼吸
    if (typeof sendLedMode === 'function') sendLedMode('idle');
    document.getElementById('quote-panel-zh').style.color = '';
    document.getElementById('quote-panel-en').style.color = '';
    document.getElementById('quote-slide-panel').classList.remove('open');
    document.getElementById('quote-slide-backdrop').classList.remove('open');
}
window.closeQuotePanel = closeQuotePanel;
window.openQuotePanel = openQuotePanel;
window.buildQuotesList = buildQuotesList;

// 把目前畫面上的粒子 scatter + dissolve，結束後呼叫 onComplete
function dissolveParticles(onComplete) {
    cancelAnimationFrame(particleAnimFrame);
    particleAnimFrame = null;

    const snapshot = [...particleCanvases];
    particleCanvases = [];
    if (snapshot.length === 0) { if (onComplete) onComplete(); return; }

    const allBounds = snapshot.map(({ canvas, w, h }) => ({
        left:   parseFloat(canvas.style.left) + PAD,
        top:    parseFloat(canvas.style.top)  + PAD,
        right:  parseFloat(canvas.style.left) + PAD + w,
        bottom: parseFloat(canvas.style.top)  + PAD + h,
    }));
    const globalCX = (Math.min(...allBounds.map(b => b.left)) + Math.max(...allBounds.map(b => b.right)))  / 2;
    const globalCY = (Math.min(...allBounds.map(b => b.top))  + Math.max(...allBounds.map(b => b.bottom))) / 2;

    snapshot.forEach(({ canvas, particles }) => {
        const canvasLeft = parseFloat(canvas.style.left) + PAD;
        const canvasTop  = parseFloat(canvas.style.top)  + PAD;
        const localCX = globalCX - canvasLeft;
        const localCY = globalCY - canvasTop;
        particles.forEach(p => {
            const dx = p.x - localCX || 0.1;
            const dy = p.y - localCY || 0.1;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const boost = Math.random() * 0.4 + 0.1;
            p.vx += (dx / dist) * boost;
            p.vy += (dy / dist) * boost;
        });
    });

    snapshot.forEach(item => { item.initialCount = item.particles.length; });

    const startTime = performance.now();
    const DURATION = 500;

    function dissolve(now) {
        const t = Math.min((now - startTime) / DURATION, 1);
        const keepFraction = 1 - t;

        let anyLeft = false;
        snapshot.forEach(({ canvas, particles, initialCount }) => {
            const target = Math.floor(initialCount * keepFraction);
            while (particles.length > target) {
                particles.splice(Math.floor(Math.random() * particles.length), 1);
            }

            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            particles.forEach(p => {
                p.x += p.vx;
                p.y += p.vy;
                ctx.beginPath();
                ctx.arc(p.x + PAD, p.y + PAD, p.r, 0, Math.PI * 2);
                ctx.fillStyle = '#000';
                ctx.fill();
            });

            if (particles.length > 0) anyLeft = true;
        });

        if (anyLeft || t < 1) {
            particleAnimFrame = requestAnimationFrame(dissolve);
        } else {
            particleAnimFrame = null;
            snapshot.forEach(({ canvas }) => canvas.remove());
            if (onComplete) onComplete();
        }
    }

    particleAnimFrame = requestAnimationFrame(dissolve);
}

// NFC 掃描成功後，粒子 scatter 並 reveal（供 nfc.js 呼叫）
window.revealQuoteInPanel = function() {
    if (typeof window.sendLedMode === 'function') window.sendLedMode('revealed');
    // 立刻顯示 zh/en 文字（粒子在透明底上叠加，慢慢透出）
    document.getElementById('quote-panel-zh').style.color = '';
    document.getElementById('quote-panel-en').style.color = '';

    dissolveParticles(() => {
        // hint 文字：先 fade out，停留 2s，再換字 fade in
        const hint = document.getElementById('quote-panel-hint');
        gsap.to(hint, {
            opacity: 0, duration: 0.4, ease: 'power2.out',
            onComplete: () => {
                const page = window.currentOpenedQuoteNumber ? getQuotePage(window.currentOpenedQuoteNumber) : null;
                hint.style.color = 'var(--gray-3)';
                hint.textContent = page ? `翻閱書本第 ${page} 頁以了解這句的脈絡` : '翻閱書本以了解這句的脈絡';
                gsap.to(hint, { opacity: 1, duration: 0.6, delay: 0.5, ease: 'power2.out' });
            }
        });
    });
};

// 累計每句雞湯被抽到次數（localStorage 本機累加；單機展演夠用）
function incrementQuoteCount(quoteId) {
    if (!quoteId) return 0;
    let counts = {};
    try { counts = JSON.parse(localStorage.getItem('quote_counts') || '{}'); } catch (e) { counts = {}; }
    counts[quoteId] = (counts[quoteId] || 0) + 1;
    try { localStorage.setItem('quote_counts', JSON.stringify(counts)); } catch (e) {}
    return counts[quoteId];
}

// 揭曉原句（NFC 掃描對應瓶子後呼叫）：1s 粒子鋪面 → 自動 dissolve → 按鈕上浮
window.revealQuote = function() {
    if (!finalQuizResult) return;
    if (typeof window.sendLedMode === 'function') window.sendLedMode('revealed');
    const q = finalQuizResult.quote;
    const numEl = document.getElementById('reveal-number');
    const zhEl = document.getElementById('reveal-zh');
    const enEl = document.getElementById('reveal-en');
    const buttons = document.querySelectorAll('#reveal-buttons .primary-btn, #reveal-buttons-web .primary-btn, #reveal-top-nav');

    // 確保每次新揭曉都回到置中狀態（收起上次展開的脈絡）
    resetBookContextState();

    numEl.textContent = `#${q.number}`;
    const rawCN = q.textCN || '';
    const rawEN = q.textEN || '';
    zhEl.textContent = rawCN;
    enEl.textContent = rawEN;
    zhEl.dataset.rawText = rawCN;
    enEl.dataset.rawText = rawEN;
    delete zhEl.dataset.tokenized;
    delete enEl.dataset.tokenized;
    tokenizeRevealText(zhEl, 'zh');
    tokenizeRevealText(enEl, 'en');

    // 預先背景載入 book.json，讓點「查看脈絡」零延遲直接動畫
    if (!bookData) {
        fetch('data/book.json')
            .then(r => r.json())
            .then(d => { if (!bookData) bookData = d; })
            .catch(() => {});
    }

    // 累計這句被抽到的次數（這次的 reveal 也算一次）→ 寫進雞湯王提示的上面那一行
    const totalCount = incrementQuoteCount(q.id);
    const countEl = document.getElementById('reveal-quote-count');
    if (countEl) countEl.textContent = `有 ${totalCount} 個人也抽到了這句雞湯`;

    // 文字先隱藏（粒子蓋住）、雞湯王/按鈕藏起來
    zhEl.style.color = '#f2f2f2';
    enEl.style.color = '#f2f2f2';
    gsap.set(buttons, { opacity: 0, y: 20, pointerEvents: 'none' });

    const mascotHint = document.getElementById('reveal-mascot-hint');
    if (mascotHint) {
        mascotHint.style.display = 'flex';
        gsap.set(mascotHint, { opacity: 0, y: 12 });
    }

    showView('quote-reveal-view');

    // showView 有 300ms fade，等 view active 再量尺寸畫粒子
    setTimeout(() => {
        startParticles([zhEl, enEl]);             // 中文 + 英文一起被粒子蓋住

        setTimeout(() => {
            // Stage 1：中英文同時揭曉（粒子散開 → 字色還原）
            zhEl.style.color = '';
            enEl.style.color = '';
            dissolveParticles(() => {
                // Stage 2：雞湯王 + 翻書提示 fade-in
                if (mascotHint) {
                    gsap.to(mascotHint, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' });
                }
                // Stage 3：兩顆按鈕最後 fade-in
                gsap.to(buttons, {
                    opacity: 1, y: 0, pointerEvents: 'auto',
                    duration: 0.6, delay: 0.5, stagger: 0.12, ease: 'power2.out'
                });
            });
        }, 1000);
    }, 400);
};

// 書本脈絡（按鈕模式沒有實體書）：Keynote / Shiki Magic Move 式逐字詞 FLIP + 交疊編輯節奏
let bookData = null;
let isContextAnimating = false;
let contextTimeline = null;

const MM_OPEN_PUNCT = new Set([...'「『（《〈【“‘(']);
const MM_CLOSE_PUNCT = new Set([...'，。、：；！？…—–」』）》〉】”’.,!?;:)']);
const MM_WORD_CHAR = /[A-Za-z0-9%+\-'.]/;

function tokenizeRevealText(el, mode) {
    if (!el) return [];
    const raw = el.dataset.rawText !== undefined ? el.dataset.rawText : el.textContent;
    if (el.dataset.tokenized === '1' && el.dataset.rawText === raw) {
        return Array.from(el.querySelectorAll('.mm-tok'));
    }
    el.dataset.rawText = raw;

    const frag = document.createDocumentFragment();
    const tokens = [];

    if (mode === 'en') {
        const parts = raw.split(/(\s+|(?<=[-–—]))/);
        let lastWasToken = false;
        parts.forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
                frag.appendChild(document.createTextNode(part));
                lastWasToken = false;
            } else {
                if (lastWasToken) frag.appendChild(document.createElement('wbr'));
                const span = document.createElement('span');
                span.className = 'mm-tok';
                span.textContent = part;
                frag.appendChild(span);
                tokens.push(span);
                lastWasToken = true;
            }
        });
    } else {
        const chars = [...raw];
        let pendingOpen = '';
        let lastWasToken = false;

        const appendToken = (text) => {
            if (lastWasToken) frag.appendChild(document.createElement('wbr'));
            const span = document.createElement('span');
            span.className = 'mm-tok';
            span.textContent = text;
            frag.appendChild(span);
            tokens.push(span);
            lastWasToken = true;
        };

        for (let i = 0; i < chars.length; i++) {
            const ch = chars[i];
            if (/\s/.test(ch)) {
                if (pendingOpen) {
                    appendToken(pendingOpen);
                    pendingOpen = '';
                }
                frag.appendChild(document.createTextNode(ch));
                lastWasToken = false;
                continue;
            }
            if (MM_OPEN_PUNCT.has(ch)) {
                pendingOpen += ch;
                continue;
            }
            if (MM_CLOSE_PUNCT.has(ch)) {
                if (lastWasToken && tokens.length > 0 && !pendingOpen) {
                    tokens[tokens.length - 1].textContent += ch;
                } else {
                    pendingOpen += ch;
                }
                continue;
            }
            if (MM_WORD_CHAR.test(ch)) {
                let word = ch;
                while (i + 1 < chars.length && MM_WORD_CHAR.test(chars[i + 1])) {
                    word += chars[++i];
                }
                appendToken(pendingOpen + word);
                pendingOpen = '';
                continue;
            }
            appendToken(pendingOpen + ch);
            pendingOpen = '';
        }

        if (pendingOpen) {
            appendToken(pendingOpen);
        }
    }

    el.replaceChildren(frag);
    el.dataset.tokenized = '1';
    return tokens;
}

function revertRevealTokens() {
    ['reveal-zh', 'reveal-en'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (el.dataset.rawText !== undefined) {
            el.textContent = el.dataset.rawText;
        }
        delete el.dataset.tokenized;
        gsap.set(el, { clearProps: 'transform,transformOrigin' });
    });
}

function resetBookContextState() {
    if (contextTimeline) {
        contextTimeline.kill();
        contextTimeline = null;
    }
    isContextAnimating = false;
    const view = document.getElementById('quote-reveal-view');
    if (view) view.classList.remove('context-open', 'context-transitioning');
    revertRevealTokens();

    const clearIds = [
        'reveal-number', 'reveal-zh', 'reveal-en',
        'reveal-buttons-web', 'reveal-top-nav',
        'reveal-context-back', 'reveal-book-divider',
        'reveal-book-body', 'reveal-context-footer'
    ];
    clearIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) gsap.set(el, { clearProps: 'opacity,transform,transformOrigin,position,left,top,width,margin,pointerEvents,zIndex' });
    });
    const bodyEl = document.getElementById('reveal-book-body');
    if (bodyEl) {
        const bodyParas = bodyEl.querySelectorAll('p');
        if (bodyParas.length) gsap.set(bodyParas, { clearProps: 'opacity,transform' });
    }
    const footerEl = document.getElementById('reveal-context-footer');
    if (footerEl) {
        const footerLogo = footerEl.querySelector('.book-footer-logo');
        if (footerLogo) footerLogo.style.visibility = '';
        const footerBtn = footerEl.querySelector('.primary-btn');
        if (footerBtn) gsap.set(footerBtn, { clearProps: 'opacity,transform' });
    }
    const logo = document.getElementById('logo');
    if (logo) {
        logo.classList.remove('logo-docked-hidden');
        gsap.set(logo, { clearProps: 'transform' });
    }
    const scrollEl = document.getElementById('reveal-scroll');
    if (scrollEl) scrollEl.scrollTop = 0;
}

function captureTokenMetrics(groups) {
    const out = {};
    Object.keys(groups).forEach(key => {
        out[key] = groups[key].map(el => ({
            el,
            rect: el.getBoundingClientRect(),
            fs: parseFloat(getComputedStyle(el).fontSize) || 16
        }));
    });
    return out;
}

function addMagicMoveToTimeline(tl, firstGroups, lastGroups, order, duration, ease) {
    order.forEach((key, idx) => {
        const first = firstGroups[key];
        const last = lastGroups[key];
        if (!first || !last || !first.length) return;
        const groupStart = idx * 0.02;
        // 同一區塊內所有 token 必須完全同步起跑與緩動，同行字詞才不會在途中拉開或碰撞
        for (let i = 0; i < first.length; i++) {
            const f = first[i];
            const l = last[i];
            const scale = f.fs / l.fs;
            const dx = f.rect.left - l.rect.left;
            const dy = f.rect.top - l.rect.top;
            tl.fromTo(f.el,
                { x: dx, y: dy, scale, transformOrigin: 'left top' },
                { x: 0, y: 0, scale: 1, duration, ease, force3D: true, clearProps: 'transform,transformOrigin' },
                groupStart
            );
        }
    });
}

window.showBookContext = async function() {
    const view = document.getElementById('quote-reveal-view');
    if (!view || isContextAnimating || view.classList.contains('context-open')) return;
    const q = finalQuizResult && finalQuizResult.quote;
    if (!q) return;

    isContextAnimating = true;
    if (!bookData) bookData = await fetch('data/book.json').then(r => r.json()).catch(() => null);
    const paras = (bookData && bookData[q.number]) || ['這句的脈絡暫時讀不到，晚點再試試。'];

    const numEl = document.getElementById('reveal-number');
    const zhEl = document.getElementById('reveal-zh');
    const enEl = document.getElementById('reveal-en');
    const buttonsWeb = document.getElementById('reveal-buttons-web');
    const topNav = document.getElementById('reveal-top-nav');
    const backBtn = document.getElementById('reveal-context-back');
    const divider = document.getElementById('reveal-book-divider');
    const bodyEl = document.getElementById('reveal-book-body');
    const footerEl = document.getElementById('reveal-context-footer');
    const footerLogo = footerEl ? footerEl.querySelector('.book-footer-logo') : null;
    const footerBtn = footerEl ? footerEl.querySelector('.primary-btn') : null;
    const scrollEl = document.getElementById('reveal-scroll');
    const logo = document.getElementById('logo');

    bodyEl.replaceChildren(...paras.map(text => {
        const p = document.createElement('p');
        p.textContent = text;
        return p;
    }));

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        view.classList.add('context-open');
        if (scrollEl) scrollEl.scrollTop = 0;
        if (footerLogo) footerLogo.style.visibility = '';
        if (logo) logo.classList.add('logo-docked-hidden');
        isContextAnimating = false;
        return;
    }

    const buttonsRect = buttonsWeb ? buttonsWeb.getBoundingClientRect() : null;
    if (logo) {
        logo.classList.remove('logo-docked-hidden', 'hidden');
        gsap.set(logo, { clearProps: 'transform' });
    }
    const logoFirst = logo ? logo.getBoundingClientRect() : null;
    const zhToks = tokenizeRevealText(zhEl, 'zh');
    const enToks = tokenizeRevealText(enEl, 'en');
    const groups = { num: [numEl], zh: zhToks, en: enToks };
    const firstGroups = captureTokenMetrics(groups);

    const bodyParas = bodyEl.querySelectorAll('p');

    view.classList.add('context-open', 'context-transitioning');
    if (scrollEl) scrollEl.scrollTop = 0;

    // 先量測 footerLogo 靜止位置（在任何 footer 子元素套用 transform 前）
    const logoLast = footerLogo ? footerLogo.getBoundingClientRect() : null;

    if (buttonsWeb && buttonsRect) {
        gsap.set(buttonsWeb, {
            position: 'fixed',
            left: buttonsRect.left + 'px',
            top: buttonsRect.top + 'px',
            width: buttonsRect.width + 'px',
            margin: 0,
            pointerEvents: 'none',
            zIndex: 15
        });
    }
    if (topNav) gsap.set(topNav, { pointerEvents: 'none' });

    // 進場內容先藏起來，等標題減速就位時交疊登場；footer 本體與背景不隱藏，由全域 #logo 滑進右下角空位
    gsap.set(backBtn, { opacity: 0, x: -6 });
    gsap.set(divider, { scaleX: 0, opacity: 1 });
    gsap.set(bodyParas, { opacity: 0, y: 12 });
    if (footerLogo) footerLogo.style.visibility = 'hidden';
    if (footerBtn) gsap.set(footerBtn, { opacity: 0, y: 8 });

    const lastGroups = captureTokenMetrics(groups);

    contextTimeline = gsap.timeline({
        onComplete: () => {
            view.classList.remove('context-transitioning');
            // 同步原子交接：footer 內 logo 顯現的同一刻藏起全域 #logo（visibility 不觸發 opacity transition）
            if (footerLogo) footerLogo.style.visibility = '';
            if (logo) {
                logo.classList.add('logo-docked-hidden');
                gsap.set(logo, { clearProps: 'transform' });
            }
            if (buttonsWeb) gsap.set(buttonsWeb, { clearProps: 'opacity,transform,position,left,top,width,margin,pointerEvents,zIndex' });
            if (topNav) gsap.set(topNav, { clearProps: 'opacity,transform,pointerEvents' });
            gsap.set([backBtn, divider, numEl], { clearProps: 'opacity,transform,transformOrigin' });
            if (footerBtn) gsap.set(footerBtn, { clearProps: 'opacity,transform' });
            if (bodyParas.length) gsap.set(bodyParas, { clearProps: 'opacity,transform' });
            contextTimeline = null;
            isContextAnimating = false;
        }
    });

    if (buttonsWeb) contextTimeline.to(buttonsWeb, { opacity: 0, y: 8, duration: 0.2, ease: 'power2.out' }, 0);
    if (topNav) contextTimeline.to(topNav, { opacity: 0, y: -6, duration: 0.2, ease: 'power2.out' }, 0);

    addMagicMoveToTimeline(contextTimeline, firstGroups, lastGroups, ['num', 'zh', 'en'], 0.68, 'power3.out');

    if (logo && logoFirst && logoLast) {
        const logoDx = logoLast.left - logoFirst.left;
        const logoDy = logoLast.top - logoFirst.top;
        contextTimeline.fromTo(logo,
            { x: 0, y: 0, xPercent: -50 },
            { x: logoDx, y: logoDy, xPercent: -50, duration: 0.68, ease: 'power3.out', force3D: true },
            0
        );
    }

    contextTimeline
        .to(backBtn, { opacity: 1, x: 0, duration: 0.34, ease: 'power2.out' }, 0.26)
        .to(divider, { scaleX: 1, duration: 0.5, ease: 'power3.out' }, 0.28)
        .to(bodyParas, { opacity: 1, y: 0, duration: 0.46, stagger: 0.06, ease: 'power2.out' }, 0.36);
    if (footerBtn) {
        contextTimeline.to(footerBtn, { opacity: 1, y: 0, duration: 0.36, ease: 'power2.out' }, 0.38);
    }
};

window.closeBookContext = function() {
    const view = document.getElementById('quote-reveal-view');
    if (!view || isContextAnimating || !view.classList.contains('context-open')) return;

    const numEl = document.getElementById('reveal-number');
    const zhEl = document.getElementById('reveal-zh');
    const enEl = document.getElementById('reveal-en');
    const buttonsWeb = document.getElementById('reveal-buttons-web');
    const topNav = document.getElementById('reveal-top-nav');
    const backBtn = document.getElementById('reveal-context-back');
    const divider = document.getElementById('reveal-book-divider');
    const bodyEl = document.getElementById('reveal-book-body');
    const footerEl = document.getElementById('reveal-context-footer');
    const footerLogo = footerEl ? footerEl.querySelector('.book-footer-logo') : null;
    const footerBtn = footerEl ? footerEl.querySelector('.primary-btn') : null;
    const scrollEl = document.getElementById('reveal-scroll');
    const logo = document.getElementById('logo');

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        view.classList.remove('context-open');
        if (scrollEl) scrollEl.scrollTop = 0;
        if (footerLogo) footerLogo.style.visibility = '';
        if (logo) logo.classList.remove('logo-docked-hidden', 'hidden');
        return;
    }

    isContextAnimating = true;

    // 階段 A：快速收掉脈絡內文與儲存按鈕並同步回捲頂端（footerLogo 保持 100% 實色不閃爍）
    const exitTargets = [backBtn, divider, bodyEl, footerBtn].filter(Boolean);
    const exitTl = gsap.timeline({
        onComplete: () => {
            const logoFrom = footerLogo ? footerLogo.getBoundingClientRect() : null;
            const zhToks = tokenizeRevealText(zhEl, 'zh');
            const enToks = tokenizeRevealText(enEl, 'en');
            const groups = { num: [numEl], zh: zhToks, en: enToks };
            const firstGroups = captureTokenMetrics(groups);

            view.classList.remove('context-open');
            view.classList.add('context-transitioning');
            if (scrollEl) scrollEl.scrollTop = 0;

            gsap.set(exitTargets, { clearProps: 'opacity,transform' });
            if (footerLogo) footerLogo.style.visibility = '';
            const bodyParas = bodyEl.querySelectorAll('p');
            if (bodyParas.length) gsap.set(bodyParas, { clearProps: 'opacity,transform' });

            let logoTo = null;
            if (logo) {
                logo.classList.remove('logo-docked-hidden', 'hidden');
                gsap.set(logo, { clearProps: 'transform' });
                logoTo = logo.getBoundingClientRect();
            }

            if (topNav) gsap.set(topNav, { opacity: 0, y: -6 });
            if (buttonsWeb) gsap.set(buttonsWeb, { opacity: 0, y: 8 });

            const lastGroups = captureTokenMetrics(groups);

            // 階段 B：由下而上（en → zh → num）流暢飛回置中位置，同時 #logo 由右下無縫滑回底部中央
            contextTimeline = gsap.timeline({
                onComplete: () => {
                    view.classList.remove('context-transitioning');
                    if (topNav) gsap.set(topNav, { clearProps: 'opacity,transform,pointerEvents' });
                    if (buttonsWeb) gsap.set(buttonsWeb, { clearProps: 'opacity,transform,pointerEvents' });
                    gsap.set(numEl, { clearProps: 'transform,transformOrigin' });
                    contextTimeline = null;
                    isContextAnimating = false;
                }
            });

            addMagicMoveToTimeline(contextTimeline, firstGroups, lastGroups, ['en', 'zh', 'num'], 0.64, 'power3.out');

            if (logo && logoFrom && logoTo) {
                const logoStartDx = logoFrom.left - logoTo.left;
                const logoStartDy = logoFrom.top - logoTo.top;
                contextTimeline.fromTo(logo,
                    { x: logoStartDx, y: logoStartDy, xPercent: -50 },
                    { x: 0, y: 0, xPercent: -50, duration: 0.64, ease: 'power3.out', force3D: true, clearProps: 'transform' },
                    0
                );
            }

            if (topNav) contextTimeline.to(topNav, { opacity: 1, y: 0, duration: 0.34, ease: 'power2.out' }, 0.30);
            if (buttonsWeb) contextTimeline.to(buttonsWeb, { opacity: 1, y: 0, duration: 0.34, ease: 'power2.out' }, 0.30);
        }
    });

    contextTimeline = exitTl;
    exitTl.to(exitTargets, { opacity: 0, duration: 0.16, ease: 'power2.out' }, 0);
    if (scrollEl && scrollEl.scrollTop > 2) {
        exitTl.to(scrollEl, { scrollTop: 0, duration: 0.16, ease: 'power2.out' }, 0);
    }
};

// 儲存雞湯：開新分頁到 card.html（存成圖片 / 長按存相簿），原本這頁留著可以回來
window.saveQuoteCard = function() {
    const q = finalQuizResult && finalQuizResult.quote;
    if (!q) return;
    window.open(`card.html#d=${toBase64Url(JSON.stringify({ n: q.number, cn: q.textCN, en: q.textEN }))}`, '_blank');
};

// 雞湯學徒（線上無 NFC 版）儲存雞湯：沿用 card.html，編號改顯示當下日期 YYYYMMDD，吉祥物改為雞湯學徒
window.saveChatQuoteCard = function() {
    if (CONFIG.useNFC || !chatAIResult) return;
    const cn = chatAIResult.textCN || '';
    const en = chatAIResult.textEN || '';
    if (!cn) return;
    const now = new Date();
    const dt = String(now.getFullYear())
        + String(now.getMonth() + 1).padStart(2, '0')
        + String(now.getDate()).padStart(2, '0');
    window.open(`card.html#d=${toBase64Url(JSON.stringify({ dt, cn, en, m: 'apprentice' }))}`, '_blank');
};

// UTF-8 字串 → base64url（card.html 的 #d= 參數）
function toBase64Url(str) {
    let binary = '';
    for (const b of new TextEncoder().encode(str)) binary += String.fromCharCode(b);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// 記錄從哪個雞湯畫面進入「查看專案」，方便返回原本的雞湯頁
let infoReturnView = null;

function updateInfoBackButton() {
    const backBtn = document.getElementById('info-back-btn');
    if (backBtn) backBtn.style.display = 'inline-flex';
}

// 進入網站瀏覽（Explore / 查看專案按鈕）
window.goToWebsite = function() {
    const active = document.querySelector('.view-container.active');
    if (active && (active.id === 'quote-reveal-view' || active.id === 'chat-result-view')) {
        infoReturnView = active.id;
    } else if (finalQuizResult && finalQuizResult.quote) {
        infoReturnView = 'quote-reveal-view';
    } else {
        infoReturnView = null;
    }
    updateInfoBackButton();
    showView('info-website-view');
    switchInfoTab('about');
};

// 從查看專案返回原本的雞湯畫面
window.goBackFromWebsite = function() {
    const infoView = document.getElementById('info-website-view');
    if (!infoView || !infoView.classList.contains('active') || infoView.classList.contains('fade-out')) return;
    if (infoReturnView) {
        const target = infoReturnView;
        infoReturnView = null;
        showView(target);
    } else {
        restart();
    }
};

// 舊入口：保留為 Website 動作的別名，避免其他地方呼叫時壞掉
window.decodeQuote = window.goToWebsite;

// 載入問題資料
async function loadQuestions() {
    try {
        const response = await fetch('data/questions.json');
        questions = await response.json();
        console.log(`載入 ${questions.length} 題問題`);
    } catch (error) {
        console.error('載入問題失敗:', error);
    }
}

// 載入 About 與 Research 資訊資料
let infoLang = 'zh';
let infoResearchEn = null;

function applyInfoLang(lang, animate = false) {
    infoLang = lang === 'en' ? 'en' : 'zh';
    const infoView = document.getElementById('info-website-view');
    if (!infoView) return;

    infoView.classList.toggle('info-lang-en', infoLang === 'en');

    // 更新語言切換按鈕：只顯示下一個目標語言（中文模式顯示 EN，英文模式顯示 中文）
    const langBtn = document.getElementById('info-lang-btn');
    if (langBtn) {
        const nextIsEn = infoLang === 'zh';
        langBtn.textContent = nextIsEn ? 'EN' : '中文';
        langBtn.classList.toggle('en', nextIsEn);
        langBtn.setAttribute('aria-label', nextIsEn ? 'Switch to English' : '切換為中文');
    }

    const backBtn = document.getElementById('info-back-btn');
    if (backBtn) {
        const label = infoLang === 'en' ? 'Back to quote' : '返回雞湯';
        backBtn.setAttribute('aria-label', label);
        backBtn.setAttribute('title', label);
    }

    // 僅更新 #info-website-view 內的文字，完全不碰全站 <html lang> 或其他頁面
    infoView.querySelectorAll('[data-info-i18n]').forEach(el => {
        if (el.dataset.zhOrig === undefined) el.dataset.zhOrig = el.textContent;
        const key = el.dataset.infoI18n;
        el.textContent = (infoLang === 'en' && infoResearchEn && infoResearchEn[key])
            ? infoResearchEn[key]
            : el.dataset.zhOrig;
    });

    infoView.querySelectorAll('[data-info-i18n-html]').forEach(el => {
        if (el.dataset.zhOrig === undefined) el.dataset.zhOrig = el.innerHTML;
        const key = el.dataset.infoI18nHtml;
        el.innerHTML = (infoLang === 'en' && infoResearchEn && infoResearchEn[key])
            ? infoResearchEn[key]
            : el.dataset.zhOrig;
    });

    if (animate) {
        const activePane = infoView.querySelector('.info-pane:not(.hidden)');
        if (activePane) {
            gsap.fromTo(activePane,
                { opacity: 0 },
                { opacity: 1, duration: 0.22, ease: 'power2.out', clearProps: 'opacity' }
            );
        }
    }
}

window.toggleInfoLang = function() {
    applyInfoLang(infoLang === 'zh' ? 'en' : 'zh', false);
};

async function loadInfoData() {
    try {
        const response = await fetch('data/info.json');
        const data = await response.json();

        // About 中文
        const aboutZhHtml = data.about.zh.map(text => `<p>${text}</p>`).join('');
        document.getElementById('about-zh').innerHTML = aboutZhHtml;

        // About 英文
        const aboutEnHtml = data.about.en.map(text => `<p>${text}</p>`).join('');
        document.getElementById('about-en').innerHTML = aboutEnHtml;

        // Research 英文翻譯字典（僅用於「查看專案」頁面切換）
        infoResearchEn = data.researchI18n?.en || null;
        applyInfoLang(infoLang, false);

    } catch (error) {
        console.error('載入資訊資料失敗:', error);
    }
}

// ============ AI 聊天路線 ============

let chatAIResult = null; // 儲存 AI 生成的結果（含 tonesCN 陣列）
let lastChatMessage = ''; // 儲存最後一次輸入的文字
let chatHistory = []; // 多輪對話紀錄 [{ role: 'user' | 'apprentice', content: string }]

// 把 slider 0-100 值對應到 5 個等級 index 0..4
function snapToneIdx(v) { return Math.round(Number(v ?? 50) / 25); }

// API 端點：Vercel 上用相對路徑；本機、區網 IP（手機連電腦測）沒有 API，打線上那份
const PROD_ORIGIN = 'https://thekingofchickensoup.vercel.app';
const API_URL = location.hostname.endsWith('.vercel.app') ? '/api/chat' : `${PROD_ORIGIN}/api/chat`;
const SEND_CARD_URL = location.hostname.endsWith('.vercel.app') ? '/api/send-card' : `${PROD_ORIGIN}/api/send-card`;

// 顯示結果頁面（autoReveal = true 時比照雞湯王：粒子鋪面 1 秒後自動散開揭曉）
let chatQuoteRevealed = false;
let chatRevealTimers = [];

function clearChatRevealTimers() {
    chatRevealTimers.forEach(id => clearTimeout(id));
    chatRevealTimers = [];
}

function showChatResult(autoReveal = false) {
    clearChatRevealTimers();
    chatQuoteRevealed = false;

    const textEl = document.getElementById('chat-translation-text');
    const enEl   = document.getElementById('chat-en-text');
    const ctxEl  = document.getElementById('chat-context');
    const hintEl = document.getElementById('chat-result-hint');
    const custBtn = document.getElementById('chat-customize-btn');

    // 直接顯示 AI 生成的原句（不再先給轉譯）
    textEl.textContent = chatAIResult.textCN || '';
    if (enEl) {
        enEl.textContent = chatAIResult.textEN || '';
        enEl.style.display = chatAIResult.textEN ? '' : 'none';
    }

    // 脈絡、儲存按鈕、客製化 dock 預設藏起來（reveal 後才出現）
    if (ctxEl)  { ctxEl.textContent = ''; ctxEl.style.display = 'none'; }
    const saveWrap = document.getElementById('chat-save-card-wrap');
    if (saveWrap) {
        gsap.killTweensOf(saveWrap);
        gsap.set(saveWrap, { opacity: 1 });
        saveWrap.style.display = 'none';
        saveWrap.classList.remove('params-disabled');
    }

    if (autoReveal) {
        hintEl.style.display = 'none';
        hintEl.style.opacity = '';
        hintEl.style.color = '';
        hintEl.textContent = '';
    } else if (CONFIG.useNFC) {
        hintEl.style.opacity = '';
        hintEl.style.color = 'var(--gray-3)';
        hintEl.textContent = '掃描裝置以解讀這句雞湯';
        hintEl.style.display = '';
    } else {
        hintEl.style.opacity = '';
        hintEl.style.color = '';
        hintEl.innerHTML = '<button class="primary-btn" onclick="this.disabled=true; revealChatQuote()">解讀這句雞湯</button>';
        hintEl.style.display = '';
    }

    document.getElementById('chat-result-actions').style.display = 'none';

    // 重置右下角 dock：整塊藏起來、內部 panel 也藏起來、按鈕回到可見狀態
    isCustomizeDockAnimating = false;
    const resultScroll = document.getElementById('chat-result-scroll');
    if (resultScroll) resultScroll.scrollTop = 0;
    const dock = document.getElementById('chat-customize-dock');
    const panel = document.getElementById('chat-params-panel');
    if (dock) {
        dock.style.display = 'none';
        gsap.set(dock, { height: 'auto', opacity: 1 });
    }
    if (panel) panel.style.display = 'none';
    if (custBtn) { custBtn.style.display = 'block'; gsap.set(custBtn, { opacity: 1 }); }

    // 文字先隱藏，粒子蓋上去
    textEl.style.color = '#f2f2f2';
    if (enEl && enEl.style.display !== 'none') enEl.style.color = '#f2f2f2';

    showView('chat-result-view');

    // 進入「等待掃描裝置」階段 → 燈條琥珀色，從最暗開始呼吸
    if (!autoReveal && typeof sendLedMode === 'function') {
        sendLedMode('await_scan');
        sendLedProgress(0);
    }

    // showView 有 300ms fade，等 view active 再量尺寸畫粒子
    const t1 = setTimeout(() => {
        const targets = [textEl];
        if (enEl && enEl.style.display !== 'none') targets.push(enEl);
        startParticles(targets);

        if (autoReveal) {
            const t2 = setTimeout(() => {
                window.revealChatQuote();
            }, 1000);
            chatRevealTimers.push(t2);
        }
    }, 400);
    chatRevealTimers.push(t1);
}

// 開始 loading 動畫（持續循環直到 API 回應）
let loadingTimeline = null;
let chatRequestSeq = 0;
let activeChatController = null;

function cancelActiveChat() {
    chatRequestSeq++;
    clearChatRevealTimers();
    if (activeChatController) {
        try { activeChatController.abort(); } catch (e) {}
        activeChatController = null;
    }
    stopLoadingAnim();
    const retrySec = document.getElementById('chat-retry-section');
    if (retrySec) retrySec.style.display = 'none';
    const loadingNav = document.getElementById('chat-loading-nav');
    if (loadingNav) loadingNav.style.display = 'none';
    document.querySelectorAll('.chat-msg .chat-thinking-text').forEach(t => {
        const m = t.closest('.chat-msg');
        if (m) m.remove();
    });
    const wrapper = document.getElementById('chat-input-wrapper');
    if (wrapper) {
        wrapper.classList.remove('is-disabled');
        wrapper.style.opacity = '';
        wrapper.style.pointerEvents = '';
    }
    const input = document.getElementById('chat-input');
    if (input) input.disabled = false;
}

function startLoadingAnim(phrases) {
    const zhEl = document.getElementById('chat-loading-zh');
    const enEl = document.getElementById('chat-loading-en');
    zhEl.textContent = '';
    if (enEl) enEl.textContent = '';

    // 支援單一字串（相容舊呼叫）或陣列
    const lines = Array.isArray(phrases)
        ? phrases
        : [phrases || '雞湯生成中...', '正在熬煮你的雞湯...', '火候剛剛好...'];

    // 洗牌，每次進入 loading 順序不同
    for (let i = lines.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lines[i], lines[j]] = [lines[j], lines[i]];
    }

    loadingTimeline = gsap.timeline({ repeat: -1 });
    lines.forEach(line => {
        loadingTimeline
            .to(zhEl, { duration: line.length * 0.08, text: line, ease: 'none' })
            .to({}, { duration: 0.8 })
            .to(zhEl, { duration: 0.2, text: '', ease: 'none' })
            .to({}, { duration: 0.3 });
    });
}

function stopLoadingAnim() {
    if (loadingTimeline) {
        loadingTimeline.kill();
        loadingTimeline = null;
    }
}

// chat-intro-view 的「確定」按鈕：觀眾看完提示後正式進入 chat-view
window.enterChatView = function() {
    initChatView();
    showView('chat-view');
};

// reveal 頁面的「雞湯學徒」按鈕：保留前面 8 題的回答，直接跳到學徒對話
// （等同 Q8 選「想多說」分支，但是發生在抽完雞湯之後）
window.goToChatFromReveal = function() {
    if (window.nfcManager) {
        nfcManager.userAnswers = userAnswers;
    }
    showView('chat-intro-view');
};

// 監看對話累計次數：第 5 則使用者訊息後讓「對話卡住了？」提示 slide up
function maybeShowStuckHint() {
    const userMsgCount = document.querySelectorAll('#chat-messages-inner .chat-msg-user').length;
    const hint = document.getElementById('stuck-hint');
    if (hint && userMsgCount >= 5) hint.classList.add('show');
}

// 初始化聊天畫面（回到學徒的第一個問候）
window.initChatView = function() {
    // 重啟對話 → 把「卡住提示」藏回去（重新累計到 5 才會再出現）
    const stuckHint = document.getElementById('stuck-hint');
    if (stuckHint) stuckHint.classList.remove('show');

    // ⚠ messages 要加到 chat-messages-inner（max-w-2xl 容器內），不是 chat-messages（外層 scrollable）
    // 加錯地方訊息會跑到 viewport 邊緣 (DevTools 開時特別明顯)
    const inner = document.getElementById('chat-messages-inner');
    if (inner) {
        inner.innerHTML = '';
        const opening = '最近你一直在想什麼事呢？';
        chatHistory = [{ role: 'apprentice', content: opening }];
        const msg = buildChatMessage('apprentice', opening);
        inner.appendChild(msg);
        gsap.fromTo(msg, { opacity: 0, y: 10 },
            { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' });
        shrinkBubbleToContent(msg.querySelector('.chat-bubble'));
    }
    const wrapper = document.getElementById('chat-input-wrapper');
    if (wrapper) {
        wrapper.style.display = '';
        wrapper.classList.remove('is-disabled');
        wrapper.style.opacity = '';
        wrapper.style.pointerEvents = '';
        gsap.set(wrapper, { y: 0 });
    }
    const input = document.getElementById('chat-input');
    if (input) { input.disabled = false; input.value = ''; }
};

// 建立一則訊息 DOM
function buildChatMessage(role, content) {
    const msg = document.createElement('div');
    msg.className = `chat-msg chat-msg-${role}`;

    if (role === 'apprentice') {
        const avatar = document.createElement('img');
        avatar.src = 'Images/雞湯學徒.png';
        avatar.alt = '';
        avatar.className = 'chat-avatar';
        msg.appendChild(avatar);
    }

    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    bubble.textContent = content;
    msg.appendChild(bubble);
    return msg;
}

// 建立「思考文字」訊息（學徒 avatar + 沒有泡泡的斜體打字機文字）
function buildChatThinking() {
    const msg = document.createElement('div');
    msg.className = 'chat-msg chat-msg-apprentice';

    const avatar = document.createElement('img');
    avatar.src = 'Images/雞湯學徒.png';
    avatar.alt = '';
    avatar.className = 'chat-avatar';
    msg.appendChild(avatar);

    const text = document.createElement('div');
    text.className = 'chat-thinking-text';
    text.textContent = '';
    msg.appendChild(text);
    return msg;
}

// 量測泡泡內文字實際換行後最寬的那行，把泡泡 width 設成「最寬一行 + padding + border」
// 為什麼用 JS：CSS 的 fit-content 在內容被 max-width 觸發換行後，box 仍會停在 max-width 不會 shrink
// 因為 text-wrap: balance 會在新寬度下重排，需要疊代量測直到收斂
function shrinkBubbleToContent(bubbleEl) {
    if (!bubbleEl) return;
    bubbleEl.style.width = '';
    let waitAttempts = 0;
    let lastWidth = -1;
    let passes = 0;

    const styles = () => getComputedStyle(bubbleEl);
    const measure = () => {
        // 若父層 view 還沒 active（display 影響 layout），等一下再量
        if ((bubbleEl.offsetParent === null || bubbleEl.offsetWidth === 0) && waitAttempts < 30) {
            waitAttempts++;
            setTimeout(measure, 100);
            return;
        }
        const range = document.createRange();
        range.selectNodeContents(bubbleEl);
        const rects = range.getClientRects();
        if (rects.length === 0) return;
        let maxWidth = 0;
        for (const r of rects) if (r.width > maxWidth) maxWidth = r.width;
        const s = styles();
        const padX = parseFloat(s.paddingLeft) + parseFloat(s.paddingRight);
        const borderX = parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth);
        const newWidth = Math.ceil(maxWidth + padX + borderX);
        // 收斂：寬度沒變 / 變大就停（balance 在新寬度下可能重排造成微小變化）
        if (newWidth === lastWidth || newWidth > lastWidth && lastWidth !== -1) return;
        lastWidth = newWidth;
        bubbleEl.style.width = newWidth + 'px';
        if (++passes < 4) requestAnimationFrame(measure);
    };
    requestAnimationFrame(measure);
}

function appendChatMessage(role, content) {
    const inner = document.getElementById('chat-messages-inner');
    const scroller = document.getElementById('chat-messages');
    if (!inner) return null;
    const msg = buildChatMessage(role, content);
    inner.appendChild(msg);
    gsap.fromTo(msg, { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' });
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    shrinkBubbleToContent(msg.querySelector('.chat-bubble'));
    return msg;
}

function appendChatThinking() {
    const inner = document.getElementById('chat-messages-inner');
    const scroller = document.getElementById('chat-messages');
    if (!inner) return null;
    const msg = buildChatThinking();
    inner.appendChild(msg);
    gsap.fromTo(msg, { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' });
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    return msg.querySelector('.chat-thinking-text');
}

// 打字機把一段文字打到某個元素，回傳 Promise
function typewriteTo(el, text, charDelay = 80) {
    return new Promise(resolve => {
        el.textContent = '';
        let i = 0;
        const tick = () => {
            if (i >= text.length) { resolve(); return; }
            el.textContent += text[i++];
            setTimeout(tick, charDelay);
        };
        tick();
    });
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// 純粹打 API 的部分（不碰 UI）
async function fetchChatResult(text) {
    const tone = document.getElementById('param-tone')?.value || 50;
    const enToggle = document.getElementById('param-en-toggle')?.checked || false;
    const length = document.getElementById('param-length')?.value || 25;

    const scores = {};
    userAnswers.forEach(opt => {
        if (opt && opt.scores) {
            Object.entries(opt.scores).forEach(([k, v]) => {
                scores[k] = (scores[k] || 0) + v;
            });
        }
    });

    if (activeChatController) {
        try { activeChatController.abort(); } catch (e) {}
    }
    const controller = new AbortController();
    activeChatController = controller;
    const timeoutId = setTimeout(() => controller.abort(), 35000);
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
                userMessage: text,
                history: chatHistory.slice(0, -1).slice(-10),
                scores,
                tone: Number(tone),
                english: enToggle,
                length: Number(length),
            })
        });
        const rawText = await response.text();
        let result;
        try {
            result = JSON.parse(rawText);
        } catch {
            result = { error: `HTTP ${response.status}: ${rawText.slice(0, 120)}` };
        }
        return { ok: response.ok, status: response.status, result };
    } finally {
        clearTimeout(timeoutId);
        if (activeChatController === controller) activeChatController = null;
    }
}

// 送出自由輸入
window.submitChat = async function() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text) return;
    lastChatMessage = text;
    chatHistory.push({ role: 'user', content: text });

    const mySeq = ++chatRequestSeq;

    const hint = document.getElementById('chat-retry-hint');
    if (hint) hint.style.display = 'none';

    // 1. 觀眾的回覆 → 右邊泡泡
    appendChatMessage('user', text);
    // 來回 5+ 次後 slide up「對話卡住了？」提示
    maybeShowStuckHint();

    // 2. 清空輸入框（保留可見但停用，切換實色灰狀態）
    input.value = '';
    input.style.height = 'auto';
    input.disabled = true;
    const wrapper = document.getElementById('chat-input-wrapper');
    if (wrapper) {
        wrapper.classList.add('is-disabled');
        wrapper.style.opacity = '';
        wrapper.style.pointerEvents = '';
    }

    // 3. 同時開始 API 呼叫（先接 .catch 防止 thinking 期間取消對話 abort 冒出 Unhandled Rejection）
    let apiSettled = false;
    const apiPromise = fetchChatResult(text);
    apiPromise.catch(() => {});
    apiPromise.finally(() => { apiSettled = true; });

    // 4. 輕量自然的思考提示（不阻塞等待 API 回覆）
    let thinkingEl = null;
    const isShort = text.length <= 6;
    await sleep(220);
    if (mySeq !== chatRequestSeq) return;
    if (!apiSettled) {
        thinkingEl = appendChatThinking();
        const firstLine = isShort ? '思考中……' : '正在看你說的……';
        await typewriteTo(thinkingEl, firstLine, 45);
        if (mySeq !== chatRequestSeq) return;
        if (!apiSettled) {
            await Promise.race([apiPromise.catch(() => {}), sleep(1200)]);
            if (mySeq !== chatRequestSeq) return;
            if (!apiSettled && thinkingEl) {
                thinkingEl.textContent = '';
                await typewriteTo(thinkingEl, isShort ? '讓我想想怎麼回應……' : '讓我想想怎麼熬……', 45);
                if (mySeq !== chatRequestSeq) return;
            }
        }
    }

    // 5. 共用工具：把 thinking 泡泡換成學徒對話泡泡 + 重新啟用輸入
    const thinkingMsg = thinkingEl ? thinkingEl.closest('.chat-msg') : null;
    const replyAsApprenticeBubble = (content) => {
        if (thinkingMsg) thinkingMsg.remove();
        appendChatMessage('apprentice', content);
        if (wrapper) {
            wrapper.classList.remove('is-disabled');
            wrapper.style.opacity = '';
            wrapper.style.pointerEvents = '';
        }
        const inputEl = document.getElementById('chat-input');
        if (inputEl) {
            inputEl.disabled = false;
            inputEl.value = '';     // 學徒回完訊息 → 輸入框淨空，等觀眾打新內容
            inputEl.style.height = 'auto';
            inputEl.focus();
        }
    };
    const goRetryView = (isQuota = false) => {
        showView('chat-loading-view');
        showRetryPrompt(isQuota);
    };

    // 6. 等 API 回來（若已完成就直接繼續，不多做人工延遲）
    let apiData = null;
    let apiErr = null;
    try { apiData = await apiPromise; } catch (err) { apiErr = err; }
    if (mySeq !== chatRequestSeq) return;

    if (apiErr) {
        console.error('Fetch error:', apiErr);
        goRetryView(false);
        return;
    }
    const { ok, status, result } = apiData;
    if (!ok || result.error) {
        console.error('API error:', result.error, 'detail:', result.detail);
        const isQuota = status === 429 || result.code === 'QUOTA_EXCEEDED' || /429|RESOURCE_EXHAUSTED|quota/i.test(result.error || '');
        goRetryView(isQuota);
        return;
    }
    if (!result.valid) {
        // 打招呼 / 太簡短 / 亂打：直接在 chat-view 用客氣的對話泡泡回應，並寫入 history
        const replyText = result.retry_message || '可以再多跟我說一點嗎？';
        chatHistory.push({ role: 'apprentice', content: replyText });
        replyAsApprenticeBubble(replyText);
        return;
    }
    // valid:true：到這一步才切到 loading view，至少顯示 1.2 秒讓「雞湯生成中」露臉
    const retrySec = document.getElementById('chat-retry-section');
    if (retrySec) retrySec.style.display = 'none';
    const loadingNav = document.getElementById('chat-loading-nav');
    if (loadingNav) loadingNav.style.display = 'none';
    showView('chat-loading-view');
    startLoadingAnim();
    await sleep(1200);
    if (mySeq !== chatRequestSeq) return;
    stopLoadingAnim();
    chatAIResult = result;
    showChatSoupResult();
};

// 顯示重試提示（在 loading 頁面；區分免費額度用完與一般逾時錯誤）
function showRetryPrompt(isQuota = false) {
    stopLoadingAnim();
    const zhEl = document.getElementById('chat-loading-zh');
    const enEl = document.getElementById('chat-loading-en');
    const descEl = document.getElementById('chat-retry-desc');
    const retrySec = document.getElementById('chat-retry-section');
    const loadingNav = document.getElementById('chat-loading-nav');
    if (isQuota) {
        zhEl.textContent = '雞湯學徒今天熬太多鍋累了';
        if (descEl) descEl.textContent = '今天的免費 AI 額度剛好用完，先改喝一碗雞湯王親自熬的吧！';
    } else {
        zhEl.textContent = '雞湯熬太久了';
        if (descEl) descEl.textContent = '雞湯學徒剛剛分心了，可以再試一次，或先改喝雞湯王的鍋子。';
    }
    if (enEl) {
        enEl.textContent = '';
        enEl.style.display = 'none';
    }
    if (retrySec) retrySec.style.display = '';
    if (loadingNav) loadingNav.style.display = 'flex';
}

// 學徒額度滿了或出錯時，一鍵切去雞湯王的鍋子（使用既有問答結果）
window.switchToKingPotFromError = function() {
    cancelActiveChat();
    calculateAndShowTranslation();
};

// 重試上一次的輸入：留在 loading 畫面直接打 API（不重複新增泡泡、不再空等打字機）
window.retryLastChat = async function() {
    if (!lastChatMessage) {
        goBackToChat();
        return;
    }
    const retrySec = document.getElementById('chat-retry-section');
    const loadingNav = document.getElementById('chat-loading-nav');
    if (retrySec) retrySec.style.display = 'none';
    if (loadingNav) loadingNav.style.display = 'none';

    const mySeq = ++chatRequestSeq;
    startLoadingAnim();

    let apiData = null;
    let apiErr = null;
    try {
        apiData = await fetchChatResult(lastChatMessage);
    } catch (err) {
        apiErr = err;
    }
    if (mySeq !== chatRequestSeq) return;

    if (apiErr) {
        console.error('Retry fetch error:', apiErr);
        showRetryPrompt(false);
        return;
    }
    const { ok, status, result } = apiData;
    if (!ok || result.error) {
        console.error('Retry API error:', result.error, 'detail:', result.detail);
        const isQuota = status === 429 || result.code === 'QUOTA_EXCEEDED' || /429|RESOURCE_EXHAUSTED|quota/i.test(result.error || '');
        showRetryPrompt(isQuota);
        return;
    }
    if (!result.valid) {
        stopLoadingAnim();
        goBackToChat();
        const replyText = result.retry_message || '可以再多跟我說一點嗎？';
        chatHistory.push({ role: 'apprentice', content: replyText });
        appendChatMessage('apprentice', replyText);
        return;
    }
    stopLoadingAnim();
    chatAIResult = result;
    showChatSoupResult();
};

// 從「熬太久」回到對話（保留所有現有訊息，讓觀眾用不同說法再試）
window.goBackToChat = function() {
    const retrySec = document.getElementById('chat-retry-section');
    if (retrySec) retrySec.style.display = 'none';
    const loadingNav = document.getElementById('chat-loading-nav');
    if (loadingNav) loadingNav.style.display = 'none';
    // 把學徒的 thinking 泡泡（如果還掛著）清掉
    const thinkingMsgs = document.querySelectorAll('.chat-msg .chat-thinking-text');
    thinkingMsgs.forEach(t => { const m = t.closest('.chat-msg'); if (m) m.remove(); });
    // 重啟輸入框
    const wrapper = document.getElementById('chat-input-wrapper');
    if (wrapper) {
        wrapper.classList.remove('is-disabled');
        wrapper.style.opacity = '';
        wrapper.style.pointerEvents = '';
    }
    const input = document.getElementById('chat-input');
    if (input) {
        input.disabled = false;
        input.value = '';
        input.style.height = 'auto';
        input.focus();
    }
    showView('chat-view');
};

// 解碼 AI 生成的原句（粒子散開 → 顯示脈絡 + 客製化按鈕 + 頂部導航）
window.revealChatQuote = function() {
    if (!chatAIResult) return;

    // 已經解析過就不再重播動畫
    if (chatQuoteRevealed) return;
    chatQuoteRevealed = true;

    const hintEl = document.getElementById('chat-result-hint');

    // 揭曉 → 燈條切回穩定白光（reveal mode）
    if (typeof window.sendLedMode === 'function') window.sendLedMode('revealed');

    const textEl   = document.getElementById('chat-translation-text');
    const enEl     = document.getElementById('chat-en-text');
    const ctxEl    = document.getElementById('chat-context');
    const actions  = document.getElementById('chat-result-actions');

    // 文字恢復顏色，粒子散開
    textEl.style.color = '';
    if (enEl && enEl.style.display !== 'none') enEl.style.color = '';

    dissolveParticles(() => {
        // 先量測語錄展開脈絡前的垂直位置，之後用 FLIP 平滑往上移到位，避免直接跳格
        const enVisible = enEl && enEl.style.display !== 'none';
        const firstTextTop = textEl ? textEl.getBoundingClientRect().top : 0;
        const firstEnTop = enVisible ? enEl.getBoundingClientRect().top : 0;

        // 切換各區塊 display 以取得語錄展開脈絡後的最終位置
        if (hintEl && hintEl.style.display !== 'none') {
            gsap.killTweensOf(hintEl);
            hintEl.style.display = 'none';
        }

        const reasoning = chatAIResult.reasoning || chatAIResult.translation;
        if (ctxEl && reasoning) {
            ctxEl.textContent = reasoning;
            ctxEl.style.display = '';
            gsap.set(ctxEl, { opacity: 0, y: 12 });
        }

        // 線上無 NFC 版才顯示「儲存雞湯」按鈕（與雞湯王卡片流程一致）
        const saveWrap = document.getElementById('chat-save-card-wrap');
        const showSave = saveWrap && !CONFIG.useNFC;
        if (saveWrap) {
            if (showSave) {
                saveWrap.style.display = 'flex';
                gsap.set(saveWrap, { opacity: 0, y: 10 });
            } else {
                saveWrap.style.display = 'none';
            }
        }

        // 語錄平滑上移到最終位置後，再淡入脈絡與按鈕
        if (textEl) {
            const dyText = firstTextTop - textEl.getBoundingClientRect().top;
            if (Math.abs(dyText) > 0.5) {
                gsap.fromTo(textEl,
                    { y: dyText },
                    { y: 0, duration: 0.65, ease: 'power3.out', force3D: true, clearProps: 'transform' }
                );
            }
        }
        if (enVisible) {
            const dyEn = firstEnTop - enEl.getBoundingClientRect().top;
            if (Math.abs(dyEn) > 0.5) {
                gsap.fromTo(enEl,
                    { y: dyEn },
                    { y: 0, duration: 0.65, ease: 'power3.out', force3D: true, clearProps: 'transform' }
                );
            }
        }

        if (ctxEl && reasoning) {
            gsap.to(ctxEl, { opacity: 1, y: 0, duration: 0.55, delay: 0.42, ease: 'power2.out', clearProps: 'transform' });
        }

        if (showSave) {
            gsap.to(saveWrap, { opacity: 1, y: 0, duration: 0.5, delay: 0.58, ease: 'power2.out', clearProps: 'transform' });
        }

        // 右下角 dock：初始只露「開始客製化」按鈕
        const dock = document.getElementById('chat-customize-dock');
        if (dock) {
            dock.style.display = 'block';
            gsap.fromTo(dock, { opacity: 0, y: 10 },
                { opacity: 1, y: 0, duration: 0.5, delay: 0.72, ease: 'power2.out' });
        }

        // 頂部導航（重新開始 / 再來一次 / 雞湯王）
        gsap.fromTo(actions,
            { display: 'flex', opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 0.6, delay: 0.85, ease: 'power2.out', clearProps: 'transform' }
        );
    });
};

let isCustomizeDockAnimating = false;

// 點「開始客製化」→ 按鈕 fade out，dock 高度向上 extend 成 panel
window.enterChatCustomize = function() {
    if (isCustomizeDockAnimating) return;
    const ctxEl = document.getElementById('chat-context');
    const btn   = document.getElementById('chat-customize-btn');
    const panel = document.getElementById('chat-params-panel');
    const dock  = document.getElementById('chat-customize-dock');
    if (!dock || !btn || !panel) return;
    isCustomizeDockAnimating = true;

    if (ctxEl) {
        const textEl = document.getElementById('chat-translation-text');
        const enEl = document.getElementById('chat-en-text');
        const saveWrap = document.getElementById('chat-save-card-wrap');
        const flipTargets = [
            textEl,
            (enEl && enEl.style.display !== 'none') ? enEl : null,
            (saveWrap && saveWrap.style.display !== 'none') ? saveWrap : null,
        ].filter(Boolean);
        gsap.to(ctxEl, { opacity: 0, duration: 0.3, ease: 'power2.in',
            onComplete: () => {
                const firstTops = flipTargets.map(el => el.getBoundingClientRect().top);
                ctxEl.style.display = 'none';
                flipTargets.forEach((el, i) => {
                    const dy = firstTops[i] - el.getBoundingClientRect().top;
                    if (Math.abs(dy) > 0.5) {
                        gsap.fromTo(el,
                            { y: dy },
                            { y: 0, duration: 0.45, ease: 'power2.out', force3D: true, clearProps: 'transform' }
                        );
                    }
                });
            }
        });
    }

    // 鎖住 dock 當前高度（= 按鈕高度）
    const h0 = dock.offsetHeight;
    dock.style.height = h0 + 'px';

    // 顯示 panel 但透明
    panel.style.display = 'flex';
    gsap.set(panel, { opacity: 0 });

    // 量展開後的目標高度：暫時藏按鈕 + 解鎖高度 → 讀 offsetHeight → 復原
    const prevBtnDisplay = btn.style.display || 'block';
    btn.style.display = 'none';
    dock.style.height = '';
    const targetH = dock.offsetHeight;
    dock.style.height = h0 + 'px';
    btn.style.display = prevBtnDisplay;

    // 按鈕 fade out → 隱藏
    gsap.to(btn, {
        opacity: 0, duration: 0.25, ease: 'power2.in',
        onComplete: () => { btn.style.display = 'none'; }
    });
    // dock 高度上長
    gsap.to(dock, {
        height: targetH, duration: 0.5, ease: 'power2.inOut', delay: 0.1,
        onComplete: () => { dock.style.height = 'auto'; isCustomizeDockAnimating = false; }
    });
    // panel fade in
    gsap.to(panel, { opacity: 1, duration: 0.4, delay: 0.3, ease: 'power2.out' });
};

// 點收起（×）→ panel 縮回按鈕，並以 FLIP 平滑顯示最新脈絡
window.exitChatCustomize = function() {
    if (isCustomizeDockAnimating) return;
    const ctxEl = document.getElementById('chat-context');
    const btn   = document.getElementById('chat-customize-btn');
    const panel = document.getElementById('chat-params-panel');
    const dock  = document.getElementById('chat-customize-dock');
    if (!dock || !btn || !panel || panel.style.display === 'none') return;
    isCustomizeDockAnimating = true;

    // 鎖住展開時高度，量收合後的目標高度
    const h0 = dock.offsetHeight;
    dock.style.height = h0 + 'px';
    panel.style.display = 'none';
    btn.style.display = 'block';
    gsap.set(btn, { opacity: 0 });
    dock.style.height = '';
    const targetH = dock.offsetHeight;
    dock.style.height = h0 + 'px';
    btn.style.display = 'none';
    panel.style.display = 'flex';

    // panel 淡出 → 隱藏後再顯示按鈕淡入（避免 immediateRender 把隱藏按鈕提早撐開造成內容往下跳）
    gsap.to(panel, {
        opacity: 0, duration: 0.2, ease: 'power2.in',
        onComplete: () => {
            panel.style.display = 'none';
            btn.style.display = 'block';
            gsap.fromTo(btn,
                { opacity: 0 },
                { opacity: 1, duration: 0.3, delay: 0.05, ease: 'power2.out' }
            );
        }
    });
    gsap.to(dock, {
        height: targetH, duration: 0.42, ease: 'power2.inOut', delay: 0.08,
        onComplete: () => { dock.style.height = 'auto'; isCustomizeDockAnimating = false; }
    });

    // 重新顯示最新脈絡，並對語錄與儲存按鈕做 FLIP 上移
    const reasoning = (chatAIResult && (chatAIResult.reasoning || chatAIResult.translation)) || '';
    if (ctxEl && reasoning) {
        const textEl = document.getElementById('chat-translation-text');
        const enEl = document.getElementById('chat-en-text');
        const saveWrap = document.getElementById('chat-save-card-wrap');
        const flipTargets = [
            textEl,
            (enEl && enEl.style.display !== 'none') ? enEl : null,
            (saveWrap && saveWrap.style.display !== 'none') ? saveWrap : null,
        ].filter(Boolean);
        const firstTops = flipTargets.map(el => el.getBoundingClientRect().top);

        ctxEl.textContent = reasoning;
        ctxEl.style.display = '';
        gsap.set(ctxEl, { opacity: 0, y: 10 });

        flipTargets.forEach((el, i) => {
            const dy = firstTops[i] - el.getBoundingClientRect().top;
            if (Math.abs(dy) > 0.5) {
                gsap.fromTo(el,
                    { y: dy },
                    { y: 0, duration: 0.5, ease: 'power3.out', force3D: true, clearProps: 'transform' }
                );
            }
        });
        gsap.to(ctxEl, { opacity: 1, y: 0, duration: 0.45, delay: 0.2, ease: 'power2.out', clearProps: 'transform' });
    }
};

// ========= 收藏雞湯卡片 =========

const SAVE_RATIOS = {
    '16:9': { w: 1280, h: 720 },
    '4:5':  { w: 900,  h: 1125 },
    '1:1':  { w: 1000, h: 1000 },
};
const SAVE_DEFAULTS = { ratio: '4:5', bg: '#f2f2f2', text: '#000000', border: '#000000', noBorder: true };

function blendHex(hexA, hexB, ratio) {
    const parse = h => {
        const clean = (h || '#000000').replace('#', '');
        return [
            parseInt(clean.slice(0, 2), 16) || 0,
            parseInt(clean.slice(2, 4), 16) || 0,
            parseInt(clean.slice(4, 6), 16) || 0,
        ];
    };
    const [r1, g1, b1] = parse(hexA);
    const [r2, g2, b2] = parse(hexB);
    const toHex = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return '#' + toHex(r1 * ratio + r2 * (1 - ratio))
               + toHex(g1 * ratio + g2 * (1 - ratio))
               + toHex(b1 * ratio + b2 * (1 - ratio));
}

function applySaveCardStyle() {
    const ratio = document.querySelector('input[name="save-ratio"]:checked')?.value || '4:5';
    const bg = document.getElementById('save-bg-color').value;
    const textColor = document.getElementById('save-text-color').value;
    const borderColor = document.getElementById('save-border-color').value;
    const noBorder = document.getElementById('save-no-border').checked;
    const { w, h } = SAVE_RATIOS[ratio];

    const card = document.getElementById('save-card');
    const wrapper = document.getElementById('save-preview-wrapper');
    if (!card || !wrapper) return;

    const availW = wrapper.clientWidth;
    const availH = wrapper.clientHeight;
    const scale = Math.min(availW / w, availH / h, 1);

    card.style.width = w + 'px';
    card.style.height = h + 'px';
    card.style.background = bg;
    card.style.color = textColor;
    card.style.border = noBorder ? 'none' : `2px solid ${borderColor}`;
    card.style.transform = `scale(${scale})`;
    card.style.transformOrigin = 'center';

    // 副標英文用實際混色后的實色（等同 75% 文字色 + 25% 底色），不用 opacity
    const enEl = document.getElementById('save-card-text-en');
    if (enEl) enEl.style.color = blendHex(textColor, bg, 0.75);

    // logo 反色：淺底用黑 logo，深底用白 logo
    const logo = document.getElementById('save-card-logo');
    if (logo) {
        const hex = bg.replace('#', '');
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        logo.style.filter = luminance > 0.6 ? 'invert(1)' : 'invert(0)';
    }
}

window.saveChatQuote = function() {
    if (!chatAIResult) return;
    document.getElementById('save-card-text').textContent = chatAIResult.textCN || '';
    const enEl = document.getElementById('save-card-text-en');
    if (enEl) {
        enEl.textContent = chatAIResult.textEN || '';
        enEl.style.display = chatAIResult.textEN ? '' : 'none';
    }
    document.getElementById('save-email').value = '';
    document.getElementById('save-status').textContent = '';
    document.getElementById('save-send-btn').disabled = false;
    resetSaveDefaults(); // 先套預設樣式
    document.getElementById('save-overlay').style.display = 'block';
    // 下一個 frame 才能算容器尺寸
    requestAnimationFrame(applySaveCardStyle);
};

window.closeSaveOverlay = function() {
    document.getElementById('save-overlay').style.display = 'none';
};

window.resetSaveDefaults = function() {
    const ratioInput = document.querySelector(`input[name="save-ratio"][value="${SAVE_DEFAULTS.ratio}"]`);
    if (ratioInput) ratioInput.checked = true;
    document.getElementById('save-bg-color').value = SAVE_DEFAULTS.bg;
    document.getElementById('save-text-color').value = SAVE_DEFAULTS.text;
    document.getElementById('save-border-color').value = SAVE_DEFAULTS.border;
    document.getElementById('save-no-border').checked = SAVE_DEFAULTS.noBorder;
    applySaveCardStyle();
};

window.sendSaveCard = async function() {
    const email = document.getElementById('save-email').value.trim();
    const statusEl = document.getElementById('save-status');
    const btn = document.getElementById('save-send-btn');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        statusEl.textContent = 'Email 格式好像不太對';
        statusEl.style.color = '#c00';
        return;
    }

    statusEl.style.color = '';
    statusEl.textContent = '雞湯打包中...';
    btn.disabled = true;

    try {
        const card = document.getElementById('save-card');
        // 截圖時先把 scale 拿掉，保證輸出原始尺寸
        const originalTransform = card.style.transform;
        card.style.transform = 'none';

        const canvas = await html2canvas(card, {
            backgroundColor: null,
            scale: 1,
            useCORS: true,
            logging: false,
        });

        card.style.transform = originalTransform;

        const pngBase64 = canvas.toDataURL('image/png');

        statusEl.textContent = '寄送中...';

        const resp = await fetch(SEND_CARD_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email,
                pngBase64,
                quoteTextCN: chatAIResult?.textCN || '',
            }),
        });

        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            throw new Error(err.error || '寄送失敗');
        }

        statusEl.style.color = '';
        statusEl.textContent = '寄出了！請去收信箱看看（可能在垃圾信）。';
        setTimeout(() => {
            closeSaveOverlay();
        }, 2500);
    } catch (err) {
        console.error('[sendSaveCard]', err);
        statusEl.style.color = '#c00';
        statusEl.textContent = '寄送失敗：' + err.message;
        btn.disabled = false;
    }
};

// 收到 ESP8266 回報「觀眾已感應到」→ 收尾 UI
window.onNFCEmulateRead = function () {
    clearTimeout(window._nfcShareTimeout);
    const btn = document.getElementById('save-nfc-btn');
    const statusEl = document.getElementById('save-nfc-status');
    if (btn) { btn.disabled = false; btn.textContent = '感應手機帶走'; }
    if (statusEl) {
        statusEl.style.color = '';
        statusEl.textContent = '送出了！觀眾手機應該已經開啟卡片';
        setTimeout(() => { statusEl.textContent = ''; }, 4000);
    }
};

// ESP8266 回報超時未感應
window.onNFCEmulateTimeout = function () {
    clearTimeout(window._nfcShareTimeout);
    const btn = document.getElementById('save-nfc-btn');
    const statusEl = document.getElementById('save-nfc-status');
    if (btn) { btn.disabled = false; btn.textContent = '感應手機帶走'; }
    if (statusEl) {
        statusEl.style.color = '#c00';
        statusEl.textContent = '超時了，再按一次試試';
    }
};

// 把卡片資料 + 當前樣式 base64 編進 URL，透過 WebSocket 丟給 ESP8266 做 NFC 模擬
window.shareCardViaNFC = function () {
    if (!chatAIResult) return;
    const statusEl = document.getElementById('save-nfc-status');
    const btn = document.getElementById('save-nfc-btn');

    if (!window.nfcManager || !nfcManager.isConnected) {
        statusEl.style.color = '#c00';
        statusEl.textContent = '裝置未連線，先檢查 WebSocket';
        return;
    }

    const payload = {
        cn: chatAIResult.textCN || '',
        en: chatAIResult.textEN || '',
        r: chatAIResult.reasoning || '',
        bg: document.getElementById('save-bg-color')?.value || SAVE_DEFAULTS.bg,
        txt: document.getElementById('save-text-color')?.value || SAVE_DEFAULTS.text,
        bd: document.getElementById('save-border-color')?.value || SAVE_DEFAULTS.border,
        nb: document.getElementById('save-no-border')?.checked ? 1 : 0,
    };

    const b64 = toBase64Url(JSON.stringify(payload));

    const isLocalOrigin = location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
    const origin = isLocalOrigin ? PROD_ORIGIN : location.origin;
    const url = `${origin}/card.html#d=${b64}`;

    console.log('[shareCardViaNFC] URL 長度:', url.length, 'URL:', url);

    if (url.length > 840) {
        statusEl.style.color = '#c00';
        statusEl.textContent = '資料太長，NFC 卡塞不下（' + url.length + ' bytes）';
        return;
    }

    const sent = nfcManager.emulateNDEF(url);
    if (!sent) {
        statusEl.style.color = '#c00';
        statusEl.textContent = '指令送不出去，再試一次';
        return;
    }

    statusEl.style.color = '';
    statusEl.textContent = '把手機靠近裝置（約 30 秒內）...';
    btn.disabled = true;
    btn.textContent = '等待感應中...';

    // 30 秒後自動重置
    clearTimeout(window._nfcShareTimeout);
    window._nfcShareTimeout = setTimeout(() => {
        btn.disabled = false;
        btn.textContent = '感應手機帶走';
        statusEl.textContent = '';
    }, 30000);
};

// 控制面板變動即時更新預覽
document.addEventListener('DOMContentLoaded', () => {
    ['save-bg-color', 'save-text-color', 'save-border-color'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', applySaveCardStyle);
    });
    const noBorderCb = document.getElementById('save-no-border');
    if (noBorderCb) noBorderCb.addEventListener('change', applySaveCardStyle);
    document.querySelectorAll('input[name="save-ratio"]').forEach(el => {
        el.addEventListener('change', applySaveCardStyle);
    });
    window.addEventListener('resize', () => {
        if (document.getElementById('save-overlay').style.display === 'block') {
            applySaveCardStyle();
        }
    });
});

// 換鍋子：保留前 5 題答案，把 q6 的選擇清掉，回到題目頁讓觀眾重選分岔
// 用在 chat-result-view（拿到 AI 雞湯後想換成雞湯王熬製）
// 也用在 chat-view（聊到一半反悔）
window.goBackToFork = function() {
    // 清掉 q6 之後的所有結果
    chatAIResult = null;
    finalQuizResult = null;
    window.finalQuizResult = null;
    infoReturnView = null;
    resetBookContextState();
    cancelActiveChat();
    lastChatMessage = '';
    chatHistory = [];
    const chatInput = document.getElementById('chat-input');
    if (chatInput) { chatInput.value = ''; chatInput.style.height = 'auto'; }

    // 把 q6（最後一題）的紀錄拔掉，前面 5 題答案保留
    const lastIdx = questions.length - 1;
    const lastQ   = questions[lastIdx];
    if (lastQ && userSelection[lastQ.id]) delete userSelection[lastQ.id];
    if (userAnswers.length > lastIdx) userAnswers = userAnswers.slice(0, lastIdx);

    // 回到 q6 頁面讓觀眾重選
    currentQuestionIndex = lastIdx;
    currentSelectedValue = null;
    currentSelectedOption = null;
    renderQuestion(currentQuestionIndex);
    showView('question-view');
};

// 從雞湯學徒結果頁直接切換到雞湯王的鍋子（保留前 5 題問答結果）
window.goToKingPotFromChat = function() {
    cancelActiveChat();
    if (typeof stopParticles === 'function') stopParticles();
    resetBookContextState();
    chatAIResult = null;
    lastChatMessage = '';
    chatHistory = [];
    const chatInput = document.getElementById('chat-input');
    if (chatInput) { chatInput.value = ''; chatInput.style.height = 'auto'; }
    calculateAndShowTranslation();
};

// 再回答一次
window.retryChatInput = function() {
    const input = document.getElementById('chat-input');
    input.value = '';
    input.style.height = 'auto';
    input.style.overflow = 'hidden';
    chatAIResult = null;
    initChatView();
    showView('chat-view');
};

// 參數調整後重新生成（留在同一頁面）
let paramDebounceTimer = null;

let seasoningTimeline = null;

function stopSeasoning(textEl, enEl) {
    if (textEl) gsap.killTweensOf(textEl);
    if (enEl) gsap.killTweensOf(enEl);
    if (seasoningTimeline) { seasoningTimeline.kill(); seasoningTimeline = null; }
}

function setParamsDisabled(disabled) {
    const panel = document.getElementById('chat-params-panel');
    const actions = document.getElementById('chat-result-actions');
    const saveWrap = document.getElementById('chat-save-card-wrap');
    if (disabled) {
        panel.classList.add('params-disabled');
        actions.classList.add('params-disabled');
        if (saveWrap) {
            saveWrap.classList.add('params-disabled');
            if (saveWrap.style.display !== 'none') {
                gsap.killTweensOf(saveWrap);
                gsap.to(saveWrap, { opacity: 0, duration: 0.3, ease: 'power2.out' });
            }
        }
    } else {
        panel.classList.remove('params-disabled');
        actions.classList.remove('params-disabled');
        if (saveWrap) {
            saveWrap.classList.remove('params-disabled');
            if (saveWrap.style.display !== 'none') {
                gsap.killTweensOf(saveWrap);
                gsap.to(saveWrap, { opacity: 1, duration: 0.4, ease: 'power2.out' });
            }
        }
    }
}

async function regenerateWithParams() {
    if (!lastChatMessage) return;

    const textEl = document.getElementById('chat-translation-text');
    const enEl = document.getElementById('chat-en-text');

    // 禁用參數面板 + 左上按鈕
    setParamsDisabled(true);

    // 打字機動畫顯示「調味中...」
    const zhSeason = '雞湯正在調味中...';

    gsap.to(textEl, {
        opacity: 0, duration: 0.3, ease: 'power2.out',
        onComplete: () => {
            textEl.textContent = '';
            gsap.to(textEl, { opacity: 1, duration: 0.1 });
            if (seasoningTimeline) seasoningTimeline.kill();
            seasoningTimeline = gsap.timeline({ repeat: -1 });
            seasoningTimeline
                .to(textEl, { duration: zhSeason.length * 0.08, text: zhSeason, ease: 'none' })
                .to({}, { duration: 0.8 })
                .to(textEl, { duration: 0.2, text: '', ease: 'none' })
                .to({}, { duration: 0.3 });
        }
    });
    if (enEl.style.display !== 'none') {
        gsap.to(enEl, {
            opacity: 0, duration: 0.3, ease: 'power2.out',
            onComplete: () => {
                enEl.textContent = '';
                gsap.to(enEl, { opacity: 1, duration: 0.1 });
            }
        });
    }

    const tone = document.getElementById('param-tone')?.value || 50;
    const enToggle = document.getElementById('param-en-toggle')?.checked || false;
    const length = document.getElementById('param-length')?.value || 50;

    const scores = {};
    userAnswers.forEach(opt => {
        if (opt && opt.scores) {
            Object.entries(opt.scores).forEach(([k, v]) => {
                scores[k] = (scores[k] || 0) + v;
            });
        }
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
                userMessage: lastChatMessage,
                history: chatHistory.slice(0, -1).slice(-10),
                scores,
                tone: Number(tone),
                english: enToggle,
                length: Number(length),
                avoidCN: (chatAIResult && Array.isArray(chatAIResult.tonesCN)) ? chatAIResult.tonesCN : [],
            })
        });
        clearTimeout(timeoutId);

        const result = await response.json();

        if (!response.ok || result.error || !result.valid) {
            stopSeasoning(textEl, enEl);
            textEl.style.opacity = 1;
            textEl.textContent = chatAIResult.textCN;
            if (enEl.style.display !== 'none') {
                enEl.style.opacity = 1;
                enEl.textContent = chatAIResult.textEN || '';
            }
            setParamsDisabled(false);
            return;
        }

        chatAIResult = result;
        const ctxEl = document.getElementById('chat-context');
        if (ctxEl) ctxEl.textContent = chatAIResult.reasoning || chatAIResult.translation || '';
        stopSeasoning(textEl, enEl);

        // fade in 新文字
        gsap.to(textEl, {
            opacity: 0, duration: 0.3,
            onComplete: () => {
                textEl.textContent = chatAIResult.textCN;
                gsap.to(textEl, { opacity: 1, duration: 0.4 });
            }
        });
        if (enEl.style.display !== 'none') {
            gsap.to(enEl, {
                opacity: 0, duration: 0.3,
                onComplete: () => {
                    enEl.textContent = chatAIResult.textEN || '';
                    gsap.to(enEl, { opacity: 1, duration: 0.4 });
                }
            });
        }

        setParamsDisabled(false);

    } catch (err) {
        clearTimeout(timeoutId);
        console.error('Regenerate error:', err);
        stopSeasoning(textEl, enEl);
        // 調味失敗，恢復原本文字
        textEl.style.opacity = 1;
        textEl.textContent = chatAIResult.textCN;
        if (enEl.style.display !== 'none') {
            enEl.style.opacity = 1;
            enEl.textContent = chatAIResult.textEN || '';
        }
        setParamsDisabled(false);
    }
}

// 只重新翻譯英文（中文保持不變）
async function retranslateEnglish() {
    if (!chatAIResult || !lastChatMessage) return;

    const enEl = document.getElementById('chat-en-text');
    if (enEl.style.display === 'none') return;

    setParamsDisabled(true);

    // 英文部分顯示 loading
    gsap.to(enEl, {
        opacity: 0, duration: 0.2,
        onComplete: () => {
            enEl.textContent = 'Translating...';
            gsap.to(enEl, { opacity: 1, duration: 0.2 });
        }
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
                userMessage: lastChatMessage,
                scores: {},
                tone: 50,
                english: true,
                length: 50,
                retranslateOnly: true,
                existingCN: chatAIResult.textCN,
            })
        });
        clearTimeout(timeoutId);

        const result = await response.json();
        if (response.ok && result.textEN) {
            chatAIResult.textEN = result.textEN;
            gsap.to(enEl, {
                opacity: 0, duration: 0.2,
                onComplete: () => {
                    enEl.textContent = result.textEN;
                    gsap.to(enEl, { opacity: 1, duration: 0.3 });
                }
            });
        } else {
            enEl.textContent = chatAIResult.textEN || '';
        }
    } catch (err) {
        clearTimeout(timeoutId);
        enEl.textContent = chatAIResult.textEN || '';
    }

    setParamsDisabled(false);
}

document.addEventListener('DOMContentLoaded', async () => {
    // 載入問題與資訊資料
    await loadQuestions();
    await loadInfoData();

    // 確定按鈕
    document.getElementById('confirm-question').addEventListener('click', confirmQuestion);

    // 參數變動 → debounce 重新生成
    function onParamChange() {
        clearTimeout(paramDebounceTimer);
        paramDebounceTimer = setTimeout(() => {
            if (chatAIResult && lastChatMessage) regenerateWithParams();
        }, 800);
    }

    // English toggle → 顯示/隱藏英文文字
    const enToggle = document.getElementById('param-en-toggle');
    if (enToggle) {
        enToggle.addEventListener('change', () => {
            const enTextEl = document.getElementById('chat-en-text');

            if (enToggle.checked) {
                if (chatAIResult && chatAIResult.textEN) {
                    enTextEl.textContent = chatAIResult.textEN;
                    enTextEl.style.display = '';
                    gsap.fromTo(enTextEl, { opacity: 0 }, { opacity: 1, duration: 0.4 });
                }
            } else {
                enTextEl.style.display = 'none';
            }
        });
    }

    // Tone slider → 即時切換已預生成的版本（不打 API），並 lazy 更新英文翻譯
    const toneSlider = document.getElementById('param-tone');
    if (toneSlider) {
        toneSlider.addEventListener('change', () => {
            if (!chatAIResult || !Array.isArray(chatAIResult.tonesCN) || chatAIResult.tonesCN.length === 0) return;
            const idx = snapToneIdx(toneSlider.value);
            const safeIdx = (idx >= 0 && idx < chatAIResult.tonesCN.length) ? idx : 2;
            const newCN = chatAIResult.tonesCN[safeIdx] || chatAIResult.textCN;
            if (!newCN || newCN === chatAIResult.textCN) return;
            chatAIResult.textCN = newCN;

            // 只有在已經 reveal（hint 已隱藏）後才需要視覺切換
            const hint = document.getElementById('chat-result-hint');
            const revealed = hint && hint.style.display === 'none';
            if (!revealed) return;

            const textEl = document.getElementById('chat-translation-text');
            const enEl = document.getElementById('chat-en-text');
            stopSeasoning(textEl, enEl);
            textEl.style.opacity = 1;
            gsap.to(textEl, {
                opacity: 0, duration: 0.2, ease: 'power2.out',
                onComplete: () => {
                    textEl.textContent = newCN;
                    gsap.to(textEl, { opacity: 1, duration: 0.35 });
                }
            });
            // 英文若開著，重新翻譯配合新中文
            if (enEl && enEl.style.display !== 'none') {
                retranslateEnglish();
            }
        });
    }

    // Length slider → 中英文都重新生成（會拿到新的 5 版 tonesCN）
    const lengthSlider = document.getElementById('param-length');
    if (lengthSlider) lengthSlider.addEventListener('change', onParamChange);


    // 聊天輸入框邏輯
    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
        const lineHeight = parseFloat(getComputedStyle(chatInput).lineHeight) || 28;
        const maxLines = 4;
        const maxScrollHeight = lineHeight * maxLines + 16; // pt padding

        // IME 組字中不過濾（避免把注音符號吃掉）
        let isComposing = false;
        chatInput.addEventListener('compositionstart', () => { isComposing = true; });
        chatInput.addEventListener('compositionend', () => {
            isComposing = false;
            chatInput.dispatchEvent(new Event('input'));
        });

        chatInput.addEventListener('input', () => {
            if (isComposing) return; // 組字中不過濾
            // 過濾：只允許中文、注音、英文、基本標點、空格（連續空格壓成一個）
            let val = chatInput.value;
            val = val.replace(/[^\u4e00-\u9fff\u3000-\u303f\u3100-\u312f\u31a0-\u31bfa-zA-Z0-9\s，。？！、；：「」''""—…·,.?!;:'"()\-\n]/g, '');
            val = val.replace(/ {2,}/g, ' ');
            if (val !== chatInput.value) chatInput.value = val;

            // 自動調整高度：先重置再量
            chatInput.style.height = 'auto';
            chatInput.style.overflow = 'hidden';
            const scrollH = chatInput.scrollHeight;
            if (scrollH > maxScrollHeight) {
                chatInput.style.height = maxScrollHeight + 'px';
                chatInput.style.overflow = 'auto';
            } else {
                chatInput.style.height = scrollH + 'px';
            }

        });

        // Enter 送出，Shift+Enter 換行
        chatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (chatInput.value.trim().length > 0) submitChat();
            }
        });

        // 手機鍵盤：iOS / 新版 Android 鍵盤只縮 visualViewport、不縮 100dvh，真的有鍵盤彈出（kb > 80）時把聊天頁高度設成可見高度並捲到最新訊息
        // 底部 logo 一律保持顯示、不藏掉
        if (IS_TOUCH) {
            const chatView = document.getElementById('chat-view');
            const chatBox = chatView.querySelector(':scope > div');
            const scroller = document.getElementById('chat-messages');
            const fit = () => {
                const vv = window.visualViewport;
                const open = document.activeElement === chatInput;
                const kb = vv ? window.innerHeight - vv.height : 0; // layout 高 − 可見高 ≈ 鍵盤高
                chatBox.style.height = (open && kb > 80) ? vv.height + 'px' : '';
                if (!open) return;
                window.scrollTo(0, 0);          // iOS 會把頁面往上推去露出輸入框，推回來
                chatView.scrollTop = 0;
                requestAnimationFrame(() => { scroller.scrollTop = scroller.scrollHeight; });
            };
            chatInput.addEventListener('focus', fit);
            chatInput.addEventListener('blur', fit);
            window.addEventListener('resize', fit);
            window.visualViewport?.addEventListener('resize', fit);
            window.visualViewport?.addEventListener('scroll', fit);
        }
    }

    // 初始化 WebSocket
    console.log('檢查 nfcManager:', window.nfcManager);
    console.log('檢查 CONFIG:', window.CONFIG);

    if (!CONFIG.useNFC) {
        console.log('按鈕模式：不連 NFC 裝置');
    } else if (window.nfcManager) {
        console.log('準備連接 WebSocket...');
        // WS 連線後推一次 idle 狀態給 ESP（ESP 剛開機不知道 app 在哪個階段）
        nfcManager.onConnect(() => {
            setTimeout(() => { if (typeof sendLedMode === 'function') sendLedMode('idle'); }, 100);
        });
        nfcManager.connect();
    } else {
        console.error('錯誤：nfcManager 未定義！');
    }

    // 無框文字按鈕：建立 hover 筆畫繪製膠囊 SVG
    initDrawnCapsules();

    // 分階段背景預載圖片（decode 進記憶體，進到各階段時直接 ready 不閃白）
    startImagePreloading();

    // 首頁動畫（等字體載完再量寬高，避免先量到備援字體寬度導致打完偏左；最多等 600ms 不卡開屏）
    const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.race([fontsReady, sleep(600)]).then(() => startHomeAnimation());
});

// ========== 圖片分階段預載（保留已解碼的 Image 實例，避免切換頁面時才下載／解碼） ==========
const preloadedImageCache = new Map();

const PRELOAD_TIER_1 = [
    'Logo/雞湯Logo.png',
    'Logo/雞湯Logo White.png',
    'Images/雞湯王出場.png',
    'Images/5個問題.png',
    'Images/雞湯王.png',
    'Images/雞湯王閉眼.png',
    'Images/雞湯學徒.png',
    'Images/雞湯學徒的鍋子.png',
    'Images/雞湯王的鍋子.png',
];

const PRELOAD_TIER_2 = [
    'Images/空白鍵.png',
    'Images/王冠.png',
    'Images/雞.png',
    'Images/葱.png',
    'Images/薑.png',
    'Images/蒜.png',
    'Images/切了的雞.png',
    'Images/切了的葱.png',
    'Images/切了的薑.png',
    'Images/切了的蒜.png',
    'Images/菜刀.png',
    'Images/鍋子.png',
    'Images/鍋子01.png',
    'Images/鍋子02.png',
    'Images/鍋子03.png',
    'Images/鍋子04.png',
    'Images/鍋子05.png',
    'Images/鍋子06.png',
    'Images/鍋子07.png',
    'Images/鍋子08.png',
    'Images/鍋子09.png',
    'Images/鍋子10.png',
    'Images/開火鍋子.png',
    'Images/火01.png',
    'Images/火02.png',
    'Images/火03.png',
    'Images/火04.png',
    'Images/火05.png',
    'Images/俯視雞湯.png',
    'Images/浮沫01.png',
    'Images/浮沫02.png',
    'Images/浮沫03.png',
    'Images/浮沫04.png',
    'Images/浮沫05.png',
    'Images/濾網.png',
    'Images/差調味料的雞湯.png',
    'Images/鹽巴.png',
    'Images/米酒.png',
    'Images/胡椒.png',
    'Images/鹽胡椒撒.png',
    'Images/鹽胡椒掉落.png',
    'Images/米酒撒.png',
    'Images/米酒掉落.png',
    'Images/煮好的雞湯.png',
];

function preloadImageBatch(urls, concurrency = 6) {
    const queue = urls.filter(url => url && !preloadedImageCache.has(url));
    if (queue.length === 0) return Promise.resolve();

    let index = 0;
    const loadOne = (url) => new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        preloadedImageCache.set(url, img);
        const done = () => {
            if (typeof img.decode === 'function') {
                img.decode().catch(() => {}).finally(resolve);
            } else {
                resolve();
            }
        };
        img.onload = done;
        img.onerror = () => resolve();
        img.src = url;
    });

    const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
        while (index < queue.length) {
            const url = queue[index++];
            await loadOne(url);
        }
    });
    return Promise.all(workers);
}

function startImagePreloading() {
    preloadImageBatch(PRELOAD_TIER_1, 6).then(() => {
        preloadImageBatch(PRELOAD_TIER_2, 6);
    });
}

// 無框文字按鈕的筆畫繪製膠囊框（SVG pathLength=1 + stroke-dashoffset）
function initDrawnCapsules() {
    const targets = document.querySelectorAll('.hover-underline');
    const syncMap = new WeakMap();
    const ro = typeof ResizeObserver === 'function'
        ? new ResizeObserver(entries => {
            entries.forEach(entry => {
                const fn = syncMap.get(entry.target);
                if (fn) fn();
            });
        })
        : null;

    targets.forEach(el => {
        if (el.dataset.capsuleInit === '1') return;
        el.dataset.capsuleInit = '1';

        const padX = 14;
        const sw = 1;

        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.classList.add('capsule-draw-svg');
        svg.setAttribute('aria-hidden', 'true');

        const fillRect = document.createElementNS(svgNS, 'rect');
        fillRect.classList.add('capsule-draw-fill');
        svg.appendChild(fillRect);

        const rect = document.createElementNS(svgNS, 'rect');
        rect.classList.add('capsule-draw-stroke');
        rect.setAttribute('pathLength', '1');
        rect.setAttribute('vector-effect', 'non-scaling-stroke');
        rect.setAttribute('shape-rendering', 'crispEdges');
        svg.appendChild(rect);
        el.appendChild(svg);

        const sync = () => {
            const ew = el.offsetWidth;
            const eh = el.offsetHeight;
            if (!ew || !eh) return;
            const w = Math.ceil(ew + padX * 2);
            const h = Math.max(40, Math.ceil(eh + 12));
            const topOffset = Math.round((h - eh) / 2) + 1;
            svg.style.left = `-${padX}px`;
            svg.style.top = `-${topOffset}px`;
            svg.style.width = `${w}px`;
            svg.style.height = `${h}px`;
            svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

            fillRect.setAttribute('x', '0');
            fillRect.setAttribute('y', '0');
            fillRect.setAttribute('width', `${w}`);
            fillRect.setAttribute('height', `${h}`);
            fillRect.setAttribute('rx', '0');
            fillRect.setAttribute('ry', '0');

            rect.setAttribute('x', `${sw / 2}`);
            rect.setAttribute('y', `${sw / 2}`);
            rect.setAttribute('width', `${Math.max(0, w - sw)}`);
            rect.setAttribute('height', `${Math.max(0, h - sw)}`);
            rect.setAttribute('rx', '0');
            rect.setAttribute('ry', '0');
            rect.setAttribute('stroke-width', `${sw}`);
        };

        syncMap.set(el, sync);
        sync();
        el.addEventListener('mouseenter', sync);
        el.addEventListener('focusin', sync);
        if (ro) ro.observe(el);
    });
}

// 首頁打字機動畫（循環）
let homeTimeline = null;

function measureExactBox(el, txt) {
    // 用暫時離屏複本量完整文字的實際寬高，不干擾正在打字的畫面
    const probe = el.cloneNode(false);
    probe.removeAttribute('id');
    probe.style.position = 'fixed';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.style.minWidth = '0';
    probe.style.minHeight = '0';
    probe.style.width = 'auto';
    probe.style.height = 'auto';
    probe.textContent = txt;
    el.parentElement.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    probe.remove();
    el.style.minWidth = Math.ceil(rect.width) + 'px';
    el.style.minHeight = Math.ceil(rect.height) + 'px';
    el.style.textAlign = 'left';
}

function startHomeAnimation() {
    const zhEl = document.getElementById('home-title-zh');
    const enEl = document.getElementById('home-title-en');
    const cta = document.getElementById('home-cta');
    const logo = document.getElementById('logo');

    const zhText = '這個人超會寫雞湯';
    const enText = 'The King of Chicken Soup';

    const syncBoxes = () => {
        measureExactBox(zhEl, zhText);
        measureExactBox(enEl, enText);
    };

    // 預先量好最終寬高並鎖住：寬度讓打字機從左打到右，高度避免英文出現時中文被擠上去
    syncBoxes();
    zhEl.textContent = '';
    enEl.textContent = '';

    // 若 CDN 字體稍後才到或視窗縮放，自動重算鎖定寬度，確保文字始終正置中
    if (document.fonts && document.fonts.addEventListener) {
        document.fonts.addEventListener('loadingdone', syncBoxes);
    }
    window.addEventListener('resize', syncBoxes);

    // 初始隱藏 logo
    gsap.set(logo, { opacity: 0 });

    // 第一輪：打字 → btn fade in → logo fade in
    const zhDur = zhText.length * 0.1;
    const enDur = enText.length * 0.04;
    const enStart = zhDur + 0.3;
    const firstRoundEnd = enStart + enDur;

    gsap.to(zhEl, { duration: zhDur, text: zhText, ease: 'none' });
    gsap.to(enEl, { duration: enDur, text: enText, ease: 'none', delay: enStart });

    // btn float up fade in
    gsap.to(cta, {
        opacity: 1, y: 0, pointerEvents: 'auto', duration: 0.8, ease: 'power2.out',
        delay: firstRoundEnd + 0.3
    });
    gsap.set(cta, { y: 20 });

    // logo fade in
    gsap.to(logo, {
        opacity: 1, duration: 0.8, ease: 'power2.out',
        delay: firstRoundEnd + 0.8,
        onComplete: () => {
            gsap.set(logo, { clearProps: 'opacity' });
            startHomeTitleLoop(zhEl, enEl, zhText, enText);
        }
    });
}

function startHomeTitleLoop(zhEl, enEl, zhText, enText) {
    const zhDur = zhText.length * 0.1;
    const enDur = enText.length * 0.04;

    homeTimeline = gsap.timeline({ repeat: -1, delay: 2 });
    homeTimeline
        // 清空
        .to(zhEl, { duration: 0.3, text: '', ease: 'none' })
        .to(enEl, { duration: 0.3, text: '', ease: 'none' }, '<')
        .to({}, { duration: 0.5 })
        // 重新打字
        .to(zhEl, { duration: zhDur, text: zhText, ease: 'none' })
        .to(enEl, { duration: enDur, text: enText, ease: 'none' }, `>0.3`)
        .to({}, { duration: 2 }); // 停留 2 秒再循環
}
