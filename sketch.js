const sceneOrder = ["station", "wharf", "grandma", "mangrove"]; // 固定捷運站、碼頭、老街、紅樹林的單向關卡順序。
const sceneInfo = { // 集中設定各關場景、角色、進入位置與通關條件。
  station: { name: "捷運站", background: "場景/捷運站.png", npc: null, spawnX: 2 / 3, requiresQuiz: false }, // 捷運站沿用現有背景素材並作為遊戲起點。
  wharf: { name: "碼頭", background: "場景/碼頭.png", npc: "wharf", spawnX: 0.2, requiresQuiz: true }, // 專案現有背景位於場景資料夾根目錄，通關問答後才能離開。
  grandma: { name: "淡水老街", background: "場景/老街.png", npc: "grandma", spawnX: 0.2, requiresQuiz: true }, // 老街使用現有攤商素材並在完成問答後解鎖紅樹林。
  mangrove: { name: "紅樹林", background: "場景/紅樹林.png", npc: "mangrove", spawnX: 0.2, requiresQuiz: true } // 紅樹林是最終關卡，不設置下一個傳送出口。
}; // 結束場景設定。
const npcImagePaths = { // 設定各場景 NPC 的待機與對話圖片路徑。
  wharf: { idle: "角色/碼頭船長/不動/0.png", talk: "角色/碼頭船長/對話/1.png" }, // 設定碼頭船長精靈圖。
  grandma: { idle: "角色/攤販/0.png", talk: "角色/攤販/1.png" }, // 暫以現有攤販精靈代表老街 NPC。
  mangrove: { idle: "角色/解說員/原地/0.png", talk: "角色/解說員/對話/0.png" } // 設定紅樹林解說員精靈圖。
}; // 結束 NPC 圖片路徑設定。
const questionBankGlobals = { wharf: "QUESTIONS_WHARF", grandma: "QUESTIONS_GRANDMA", mangrove: "QUESTIONS_MANGROVE" }; // 對照各場景題庫的指定全域變數名稱。
const questionPromptNames = { wharf: "碼頭船長", grandma: "阿婆攤商", mangrove: "濕地導覽員" }; // 設定各關卡題目下方提示按鈕的固定角色名稱。
const soundPaths = { correct: "答對.wav", hint: null, wrong: "答錯.wav", transfer: "傳送.wav" }; // 專案目前沒有提示音檔，因此提示音直接使用合成備援。
const playerIdlePath = "角色/主角/原地/原地.png"; // 設定主角單格待機精靈圖路徑。
const playerWalkPath = "角色/主角/走路/走路.png"; // 設定主角三格走路精靈圖路徑。
const playerFrameWidth = 28; // 設定待機精靈圖每格原始寬度。
const playerWalkSheetWidth = 94; // 設定走路精靈圖總寬度。
const playerWalkFrameCount = 3; // 設定走路精靈圖的格數。
const playerFrameHeight = 60; // 設定主角精靈圖的原始高度。
const quizQuestionCount = 2; // 設定每次與 NPC 對話後要回答的題數。
let sceneImages = {}; // 儲存所有場景背景圖片。
let npcImages = {}; // 儲存各 NPC 的待機與對話圖片。
let playerIdleImage; // 儲存主角待機精靈圖。
let playerWalkImage; // 儲存主角走路精靈圖。
let soundFiles = {}; // 儲存載入成功的本機音效檔。
let currentScene = "station"; // 記錄目前所在場景。
let playerX = 0; // 記錄主角水平中心位置。
let facingDirection = 1; // 記錄主角面向方向，正值為右、負值為左。
let hearts = 3; // 記錄玩家剩餘愛心數。
let gameState = "explore"; // 管理探索、對話、問答、回饋與結束等狀態。
let currentQuestion = null; // 儲存目前顯示的題目與標準化選項。
let quizState = null; // 儲存目前問答回合的進度。
let feedbackText = ""; // 儲存答題後顯示的回饋文字。
let statusMessage = ""; // 儲存場景切換或問答完成提示。
let statusUntil = 0; // 記錄一般提示的結束時間。
let audioUnlocked = false; // 記錄是否已由使用者互動解鎖瀏覽器音訊。
let fallbackAudioContext = null; // 儲存原生 Web Audio API 合成音效用的音訊情境。
let hintMessage = ""; // 儲存目前顯示的 NPC 提示文字。
let hintExpanded = false; // 記錄目前題目的提示是否已展開。
let usedQuestionIndices = { wharf: new Set(), grandma: new Set(), mangrove: new Set() }; // 記錄各題庫已抽過的題目索引。
let completedQuizzes = { wharf: false, grandma: false, mangrove: false }; // 記錄各 NPC 問答是否完成。
let optionHitAreas = []; // 儲存問答選項的位置供滑鼠點擊判斷。
let questionHintButtonArea = null; // 儲存題目下方提問按鈕的位置供滑鼠點擊判斷。
let totalAnswered = 0; // 記錄通關結算需要統計的總作答題數。
let totalCorrectAnswers = 0; // 記錄通關結算需要統計的答對題數。
let touchControls = null; // 儲存手機虛擬移動與互動按鈕的 DOM 元素。
let activeVirtualPointers = new Map(); // 以指標識別碼追蹤多點觸控的按住方向。
let lastAnswerAt = -Infinity; // 記錄最近一次作答時間以避免觸控連點重複判分。
let lastHintToggleAt = -Infinity; // 記錄最近一次提示切換時間以避免誤觸連點。
let lastInteractionTapAt = -Infinity; // 記錄最近一次觸控互動時間以避免重複傳送或開啟對話。
function preload() { // 在遊戲開始前載入場景與角色圖片。
  Object.entries(sceneInfo).forEach(([sceneKey, scene]) => { // 逐一處理所有場景設定。
    sceneImages[sceneKey] = loadImageSafely(scene.background, `${scene.name}背景`); // 載入場景背景並註冊錯誤提示。
  }); // 結束場景背景載入迴圈。
  Object.entries(npcImagePaths).forEach(([npcKey, paths]) => { // 逐一處理各 NPC 圖片設定。
    npcImages[npcKey] = { idle: loadImageSafely(paths.idle, `${npcKey}待機角色`), talk: loadImageSafely(paths.talk, `${npcKey}對話角色`) }; // 載入 NPC 待機與對話圖片。
  }); // 結束 NPC 圖片載入迴圈。
  playerIdleImage = loadImageSafely(playerIdlePath, "主角待機精靈圖"); // 載入主角待機精靈圖。
  playerWalkImage = loadImageSafely(playerWalkPath, "主角走路精靈圖"); // 載入主角走路精靈圖。
} // 結束素材載入程序。
function loadImageSafely(path, label) { // 載入圖片並在失敗時保留可讀錯誤訊息。
  return loadImage(path, undefined, () => { // 使用 p5.js 圖片載入失敗回呼。
    const message = `${label}載入失敗，請確認路徑：${path}`; // 組合圖片載入失敗說明。
    console.error(message); // 在開發者主控台明確顯示圖片錯誤。
  }); // 結束圖片載入呼叫。
} // 結束安全圖片載入函式。
function loadSoundSafely(path) { // 非阻塞載入本機音效並在缺檔時安靜使用合成備援。
  if (!path || typeof loadSound !== "function") return null; // 空路徑或 p5.sound 不可用時不發出請求。
  try { // 捕捉本機音效載入器同步錯誤以保護遊戲初始化。
    return loadSound(path, undefined, () => {}); // 非阻塞載入音檔，失敗時由播放函式改用合成音效。
  } catch { // 音效載入失敗時不顯示畫面或主控台提示。
    return null; // 將音效失敗交由 Web Audio API 備援。
  } // 結束安全音效載入。
} // 結束安全音效載入函式。
function setup() { // 建立全螢幕畫布並檢查題庫。
  createCanvas(windowWidth, windowHeight); // 依瀏覽器視窗大小建立畫布。
  pixelDensity(1); // 使用一致的畫布座標，避免高解析度螢幕造成尺寸混淆。
  noSmooth(); // 保留像素風精靈圖的清晰邊緣。
  textFont("sans-serif"); // 使用跨平台通用字型繪製介面。
  frameRate(60); // 設定遊戲更新速率。
  playerX = width * 2 / 3; // 將主角初始位置放在畫布寬度的三分之二處。
  createTouchControls(); // 建立可供手機使用的虛擬方向與互動按鈕。
  validateQuestionBanks(); // 啟動時檢查三個題庫是否存在且非空。
  Object.entries(soundPaths).forEach(([soundKey, path]) => { // 在畫布啟動後非阻塞載入本機音效。
    soundFiles[soundKey] = loadSoundSafely(path); // 儲存音效物件並在載入失敗時改用合成備援。
  }); // 結束非阻塞本機音效載入迴圈。
} // 結束畫布初始化。
function validateQuestionBanks() { // 檢查題庫全域變數並提供明確防呆提示。
  Object.entries(questionBankGlobals).forEach(([sceneKey, globalName]) => { // 逐一檢查三個題庫全域變數。
    const bank = window[globalName]; // 從 window 讀取一般 script 載入的題庫。
    if (!Array.isArray(bank) || bank.length === 0) { // 判斷題庫是否缺漏、型別錯誤或為空陣列。
      console.warn(`${sceneInfo[sceneKey].name}題庫缺漏或為空：window.${globalName}`); // 僅在主控台提示題庫缺漏並保留安全防呆。
    } // 結束題庫檢查。
  }); // 結束題庫全域變數檢查迴圈。
} // 結束題庫檢查函式。
function isTouchLayout() { // 判斷目前是否需要顯示觸控操作介面。
  const coarsePointer = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches; // 偵測手機或平板的粗略觸控指標。
  return width <= 760 || coarsePointer; // 窄螢幕或觸控裝置皆顯示虛擬控制器。
} // 結束觸控版面判斷。
function createTouchControls() { // 建立手機方向按鈕與情境互動按鈕。
  const container = document.createElement("div"); // 建立覆蓋於畫布上的觸控控制層。
  container.className = "touch-controls"; // 指定觸控控制層的自適應樣式。
  container.setAttribute("aria-label", "遊戲觸控控制"); // 為輔助科技標記控制區用途。
  const movement = document.createElement("div"); // 建立左右移動按鈕容器。
  movement.className = "touch-movement"; // 指定移動按鈕容器樣式。
  const left = document.createElement("button"); // 建立虛擬左移按鈕。
  left.type = "button"; // 避免按鈕觸發表單預設行為。
  left.className = "touch-button"; // 指定方向按鈕共同樣式。
  left.textContent = "←"; // 顯示向左箭頭。
  left.setAttribute("aria-label", "按住向左移動"); // 為左移按鈕提供操作說明。
  const right = document.createElement("button"); // 建立虛擬右移按鈕。
  right.type = "button"; // 避免按鈕觸發表單預設行為。
  right.className = "touch-button"; // 指定方向按鈕共同樣式。
  right.textContent = "→"; // 顯示向右箭頭。
  right.setAttribute("aria-label", "按住向右移動"); // 為右移按鈕提供操作說明。
  const interact = document.createElement("button"); // 建立 NPC 對話或傳送操作按鈕。
  interact.type = "button"; // 避免按鈕觸發表單預設行為。
  interact.className = "touch-button touch-interact"; // 指定明顯的情境互動按鈕樣式。
  interact.hidden = true; // 無可用互動時先隱藏按鈕。
  movement.append(left, right); // 將左右移動按鈕加入控制容器。
  container.append(movement, interact); // 將移動與互動按鈕加入觸控控制層。
  document.body.appendChild(container); // 將觸控控制層加入網頁。
  touchControls = { container, left, right, interact }; // 保存元素參照供畫格更新操作狀態。
  bindVirtualDirectionButton(left, "left"); // 設定虛擬左鍵的多點觸控按住行為。
  bindVirtualDirectionButton(right, "right"); // 設定虛擬右鍵的多點觸控按住行為。
  interact.addEventListener("click", (event) => { // 以點擊或輔助科技啟動目前可用互動。
    event.preventDefault(); // 避免互動按鈕引發瀏覽器預設操作。
    event.stopPropagation(); // 避免同一次觸控穿透畫布造成重複操作。
    activateTouchInteraction(); // 執行目前關卡的對話或前進傳送。
  }); // 結束情境互動按鈕事件設定。
  interact.addEventListener("pointerdown", (event) => { // 阻止按鈕按下事件傳至畫布。
    event.preventDefault(); // 關閉手機長按或雙擊的瀏覽器預設行為。
    event.stopPropagation(); // 將此指標事件限制在互動按鈕內。
  }); // 結束互動按鈕指標事件設定。
  document.addEventListener("pointermove", updateVirtualPointer); // 追蹤手指移動並在滑出按鈕時取消移動狀態。
  document.addEventListener("pointerup", releaseVirtualPointer); // 放開任一手指時解除對應方向狀態。
  document.addEventListener("pointercancel", releaseVirtualPointer); // 系統中斷觸控時解除對應方向狀態。
  window.addEventListener("blur", clearVirtualPointers); // 切換分頁或失去焦點時防止方向按鍵卡住。
  updateTouchControls(); // 立即依裝置種類設定控制層顯示狀態。
} // 結束觸控控制器建立。
function bindVirtualDirectionButton(button, direction) { // 為虛擬方向按鈕設定按住與多指追蹤。
  button.addEventListener("pointerdown", (event) => { // 按下方向按鈕時開始追蹤此指標。
    if (event.pointerType === "mouse" && event.button !== 0) return; // 忽略滑鼠右鍵等非主要按鍵。
    event.preventDefault(); // 阻止觸控手勢觸發瀏覽器縮放或選取。
    event.stopPropagation(); // 避免方向操作穿透至畫布。
    activeVirtualPointers.set(event.pointerId, { direction, button }); // 以指標識別碼記錄此手指正在按住的方向。
    if (typeof button.setPointerCapture === "function") button.setPointerCapture(event.pointerId); // 持續接收滑出按鈕邊界的指標事件。
    updateVirtualButtonStates(); // 更新按鈕按下的視覺狀態。
  }); // 結束方向按鈕按下事件設定。
  button.addEventListener("contextmenu", (event) => event.preventDefault()); // 禁止長按方向按鈕開啟瀏覽器內容選單。
} // 結束方向按鈕事件設定。
function updateVirtualPointer(event) { // 手指滑出原方向按鈕時取消該方向的按住狀態。
  const pointer = activeVirtualPointers.get(event.pointerId); // 查詢目前指標所控制的方向按鈕。
  if (!pointer) return; // 非控制方向的指標不需更新。
  const bounds = pointer.button.getBoundingClientRect(); // 取得原方向按鈕在視窗中的有效範圍。
  const isInside = event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom; // 判斷指標是否仍位於按鈕範圍內。
  if (!isInside) releaseVirtualPointer(event); // 滑出按鈕即取消按住，避免放開後角色持續移動。
} // 結束方向指標移動判斷。
function releaseVirtualPointer(event) { // 解除單一指標對應的虛擬方向按住狀態。
  if (!activeVirtualPointers.delete(event.pointerId)) return; // 只處理已追蹤的指標並避免重複清除。
  updateVirtualButtonStates(); // 依剩餘手指更新方向按鈕的視覺狀態。
} // 結束單一指標釋放。
function clearVirtualPointers() { // 清除所有虛擬方向狀態以避免控制器卡鍵。
  if (activeVirtualPointers.size === 0) return; // 沒有按住指標時不需更新。
  activeVirtualPointers.clear(); // 解除所有追蹤中的手指方向。
  updateVirtualButtonStates(); // 清除方向按鈕的按下樣式。
} // 結束全部指標釋放。
function updateVirtualButtonStates() { // 依目前追蹤中的手指更新左右按鈕外觀。
  if (!touchControls) return; // 控制器尚未建立時不需更新外觀。
  touchControls.left.classList.toggle("is-pressed", isVirtualDirectionPressed("left")); // 顯示左按鈕是否正被任一手指按住。
  touchControls.right.classList.toggle("is-pressed", isVirtualDirectionPressed("right")); // 顯示右按鈕是否正被任一手指按住。
} // 結束方向按鈕外觀更新。
function isVirtualDirectionPressed(direction) { // 判斷指定虛擬方向目前是否有手指按住。
  return Array.from(activeVirtualPointers.values()).some((pointer) => pointer.direction === direction); // 支援多點觸控並保留同方向其他手指的按住狀態。
} // 結束虛擬方向狀態判斷。
function updateTouchControls() { // 依裝置、遊戲狀態和互動距離顯示觸控按鈕。
  if (!touchControls) return; // DOM 控制器尚未建立時不需同步。
  const showControls = isTouchLayout(); // 判斷是否應顯示手機或平板控制器。
  touchControls.container.style.display = showControls ? "block" : "none"; // 窄螢幕或觸控裝置顯示控制器。
  if (!showControls) { // 切回桌機寬螢幕時清除可能殘留的方向輸入。
    clearVirtualPointers(); // 確保隱藏控制器時角色不會繼續移動。
    return; // 桌機不需更新觸控按鈕內容。
  } // 結束桌機顯示狀態處理。
  const canExplore = gameState === "explore" && hearts > 0; // 只有探索狀態才允許觸控移動與互動。
  touchControls.left.hidden = !canExplore; // 問答或結束時隱藏左移按鈕。
  touchControls.right.hidden = !canExplore; // 問答或結束時隱藏右移按鈕。
  if (!canExplore) clearVirtualPointers(); // 進入問答或結束狀態時立刻解除所有移動按住。
  const interaction = canExplore ? getExploreInteraction() : null; // 取得當前位置唯一允許的對話或傳送動作。
  touchControls.interact.hidden = !interaction; // 無可用互動時隱藏情境按鈕。
  touchControls.interact.disabled = interaction === "lockedPortal" || interaction === "completedNpc"; // 未通關或已完成 NPC 對話時停用按鈕。
  if (interaction === "npc") touchControls.interact.textContent = "對話"; // 靠近未完成問答的 NPC 時顯示對話按鈕。
  else if (interaction === "portal") touchControls.interact.textContent = `傳送至${sceneInfo[getNextSceneKey()].name}`; // 出口解鎖時顯示下一個場景名稱。
  else if (interaction === "lockedPortal") touchControls.interact.textContent = "先完成問答"; // 出口鎖定時清楚說明尚未通關。
  else if (interaction === "completedNpc") touchControls.interact.textContent = "本關已完成"; // 已完成 NPC 問答時提示前往右側傳送點。
} // 結束觸控按鈕狀態同步。
function activateTouchInteraction() { // 以觸控互動按鈕啟動探索中的對話或傳送。
  if (millis() - lastInteractionTapAt < 400 || gameState !== "explore" || hearts <= 0) return; // 防止連點重複啟動或在鎖定狀態操作。
  lastInteractionTapAt = millis(); // 記錄互動時間以阻擋快速連點。
  unlockAudio(); // 讓互動按鈕成為解鎖音效的有效使用者手勢。
  handleExploreKey(); // 依互動距離執行 NPC 對話或固定順序傳送。
} // 結束觸控互動按鈕操作。
function draw() { // 每個畫格更新場景、角色與固定介面。
  if (hintExpanded && (gameState !== "question" || !isNearNpc())) { // 關閉問答或離開 NPC 範圍時自動收合題目提示。
    hintExpanded = false; // 將提示按鈕重設為收合狀態。
    hintMessage = ""; // 清除離開互動範圍後的提示文字。
  } // 結束提示自動收合檢查。
  drawBackground(); // 繪製目前場景滿版背景。
  drawPortal(); // 繪製場景出口傳送光點。
  drawNpc(); // 繪製目前場景 NPC。
  drawPlayer(); // 更新並繪製主角精靈動畫。
  drawHud(); // 固定繪製愛心、場景名稱與互動提示。
  if (gameState === "dialogue") drawDialogue(); // 對話狀態時繪製 NPC 對話框。
  if (gameState === "question") drawQuestion(); // 問答狀態時繪製題目與選項。
  if (gameState === "feedback") drawFeedback(); // 回饋狀態時顯示答題結果與提示。
  if (gameState === "gameover") drawGameOver(); // 愛心歸零時顯示結束與重試畫面。
  if (gameState === "victory") drawVictory(); // 最終關卡完成時顯示通關結算。
  if (statusMessage && millis() < statusUntil) drawStatusMessage(); // 在期限內顯示一般狀態提示。
  updateTouchControls(); // 依裝置大小、關卡狀態與互動距離更新觸控按鈕。
} // 結束畫格更新。
function drawBackground() { // 以置中裁切方式維持背景比例並填滿畫布。
  const backgroundImage = sceneImages[currentScene]; // 取得目前場景對應的背景圖片。
  if (!backgroundImage || backgroundImage.width === 0 || backgroundImage.height === 0) { // 背景圖片缺漏或尚未成功載入時採用防呆畫面。
    background(26, 34, 46); // 以深色背景確保遊戲畫面仍可正常顯示。
    return; // 背景圖片不可用時結束繪製。
  } // 結束背景載入狀態檢查。
  const imageAspect = backgroundImage.width / backgroundImage.height; // 計算背景來源寬高比。
  const canvasAspect = width / height; // 計算畫布寬高比。
  if (imageAspect > canvasAspect) { // 背景較寬時裁去圖片左右兩側。
    const sourceWidth = backgroundImage.height * canvasAspect; // 依畫布比例計算來源裁切寬度。
    const sourceX = (backgroundImage.width - sourceWidth) / 2; // 計算置中裁切的水平起點。
    imageMode(CORNER); // 確保背景以畫布左上角為繪圖起點。
    image(backgroundImage, 0, 0, width, height, sourceX, 0, sourceWidth, backgroundImage.height); // 置中裁切並繪製滿版背景。
  } else { // 背景較高時裁去圖片上下兩側。
    const sourceHeight = backgroundImage.width / canvasAspect; // 依畫布比例計算來源裁切高度。
    const sourceY = (backgroundImage.height - sourceHeight) / 2; // 計算置中裁切的垂直起點。
    imageMode(CORNER); // 確保背景以畫布左上角為繪圖起點。
    image(backgroundImage, 0, 0, width, height, 0, sourceY, backgroundImage.width, sourceHeight); // 置中裁切並繪製滿版背景。
  } // 結束背景比例裁切。
} // 結束背景繪製函式。
function drawPlayer() { // 依鍵盤狀態移動主角並繪製待機或走路精靈。
  const rightPressed = gameState === "explore" && hearts > 0 && (keyIsDown(RIGHT_ARROW) || isVirtualDirectionPressed("right")); // 支援右方向鍵與手機虛擬右鍵。
  const leftPressed = gameState === "explore" && hearts > 0 && (keyIsDown(LEFT_ARROW) || isVirtualDirectionPressed("left")); // 支援左方向鍵與手機虛擬左鍵。
  const isWalking = rightPressed !== leftPressed; // 同時按下左右鍵時停止移動並回到待機狀態。
  if (isWalking) { // 主角正在移動時更新方向與位置。
    facingDirection = rightPressed ? 1 : -1; // 讓主角面向目前行進方向。
    playerX += facingDirection * Math.max(1, width * 0.006); // 依畫布寬度調整主角移動速度。
  } // 結束移動更新。
  const scaleFactor = getPlayerScale(); // 取得依畫布寬高計算的等比例角色縮放值。
  const maxFrameWidth = getPlayerMaxFrameWidth(); // 取得縮放後走路格的最大寬度作為邊界依據。
  const scaledHalfWidth = maxFrameWidth * scaleFactor / 2; // 計算走路精靈格縮放後的半寬。
  playerX = constrain(playerX, scaledHalfWidth, width - scaledHalfWidth); // 以縮放後角色寬度限制左右畫布邊界。
  const sprite = isWalking ? playerWalkImage : playerIdleImage; // 依移動狀態選擇走路或待機精靈圖。
  const displayHeight = playerFrameHeight * scaleFactor; // 計算縮放後主角高度。
  let sourceX = 0; // 設定目前精靈格的來源水平起點。
  let sourceWidth = playerFrameWidth; // 設定目前精靈格的來源寬度。
  if (isWalking) { // 走路狀態依序裁切三格動畫。
    const frameIndex = floor(frameCount / 8) % playerWalkFrameCount; // 依畫格計數循環播放三格走路動畫。
    sourceX = floor(frameIndex * playerWalkSheetWidth / playerWalkFrameCount); // 計算整數像素的精靈格裁切起點。
    sourceWidth = floor((frameIndex + 1) * playerWalkSheetWidth / playerWalkFrameCount) - sourceX; // 以整數邊界正確處理總寬 94 的三格素材。
  } // 結束走路精靈格裁切計算。
  const displayWidth = sourceWidth * scaleFactor; // 依來源格實際寬度計算等比例顯示寬度。
  if (!sprite || sprite.width === 0 || sprite.height === 0) return; // 素材缺漏時略過繪製以避免遊戲中斷。
  push(); // 暫存畫布狀態供角色方向翻轉使用。
  translate(playerX, height); // 將座標原點移至主角水平中心與畫布底部。
  if (facingDirection < 0) scale(-1, 1); // 主角向左時水平翻轉精靈圖。
  imageMode(CORNER); // 以角色精靈圖左上角作為繪製基準。
  image(sprite, -displayWidth / 2, -displayHeight, displayWidth, displayHeight, sourceX, 0, sourceWidth, playerFrameHeight); // 裁切目前精靈格並將主角底部對齊畫布底端。
  pop(); // 還原角色翻轉前的畫布狀態。
} // 結束主角繪製函式。
function getPlayerScale() { // 計算同時符合畫布寬高的主角等比例縮放。
  const heightScale = height * 0.2 / playerFrameHeight; // 將主角高度限制在畫布高度的五分之一內。
  const widthScale = width * 0.2 / getPlayerMaxFrameWidth(); // 將最寬走路格限制在畫布寬度的五分之一內。
  return Math.min(heightScale, widthScale); // 取較小比例以避免角色變形或超出畫布。
} // 結束主角縮放計算。
function getPlayerMaxFrameWidth() { // 取得走路精靈格的最大來源寬度。
  return Math.ceil(playerWalkSheetWidth / playerWalkFrameCount); // 向上取整涵蓋總寬度不能整除時較寬的最後一格。
} // 結束走路格寬度計算。
function drawNpc() { // 在對應場景繪製待機或對話中的 NPC。
  const scene = sceneInfo[currentScene]; // 取得目前場景設定。
  if (!scene.npc) return; // 初始捷運站沒有 NPC 時直接結束繪製。
  const npcState = npcImages[scene.npc]; // 取得目前 NPC 的素材集合。
  if (!npcState) return; // NPC 素材集合不存在時安全結束。
  const talking = gameState === "dialogue" || gameState === "question" || gameState === "feedback"; // 對話與問答期間顯示 NPC 對話圖片。
  const sprite = talking && npcState.talk ? npcState.talk : npcState.idle; // 優先採用對話精靈，否則使用待機精靈。
  if (!sprite || sprite.width === 0 || sprite.height === 0) return; // 素材載入失敗時略過 NPC 繪製。
  const npcScale = Math.min(height * 0.18 / sprite.height, width * 0.12 / sprite.width); // 依畫布寬高等比例縮放 NPC。
  const npcWidth = sprite.width * npcScale; // 計算 NPC 顯示寬度。
  const npcHeight = sprite.height * npcScale; // 計算 NPC 顯示高度。
  const npcX = getNpcX(); // 取得 NPC 的水平中心位置。
  imageMode(CORNER); // 以 NPC 精靈圖左上角為繪圖基準。
  image(sprite, npcX - npcWidth / 2, height - npcHeight, npcWidth, npcHeight); // 將 NPC 底部對齊畫布底端。
} // 結束 NPC 繪製函式。
function getNpcX() { // 計算 NPC 在目前場景中的水平中心位置。
  return width * 0.78; // 將 NPC 放在靠近畫面右側的位置。
} // 結束 NPC 位置計算。
function getPortalX() { // 依場景出口方向取得傳送點水平位置。
  return width * 0.9; // 所有可前進傳送點固定位於畫面右側。
} // 結束傳送點位置計算。
function getNextSceneKey() { // 依固定關卡順序取得唯一允許前往的下一關。
  const sceneIndex = sceneOrder.indexOf(currentScene); // 查詢目前場景在固定順序中的索引。
  return sceneIndex >= 0 && sceneIndex < sceneOrder.length - 1 ? sceneOrder[sceneIndex + 1] : null; // 最終關卡沒有下一個場景。
} // 結束下一關查詢。
function canLeaveCurrentScene() { // 檢查目前關卡是否已完成必要問答。
  return !sceneInfo[currentScene].requiresQuiz || completedQuizzes[currentScene]; // 起始關不需答題，其餘關卡須完成問答才能前進。
} // 結束關卡通關檢查。
function isNearX(targetX, ratio = 0.075) { // 判斷主角是否接近指定互動物件。
  return Math.abs(playerX - targetX) <= Math.max(width * ratio, getPlayerMaxFrameWidth() * getPlayerScale() / 2); // 以畫布比例和角色半寬設定互動距離。
} // 結束互動距離判斷。
function isNearPortal() { // 判斷主角是否靠近目前場景的傳送點。
  return Boolean(getNextSceneKey()) && isNearX(getPortalX(), 0.075); // 僅在存在下一關時判斷右側傳送點距離。
} // 結束傳送點距離判斷。
function isNearNpc() { // 判斷主角是否靠近目前場景 NPC。
  return Boolean(sceneInfo[currentScene].npc) && isNearX(getNpcX(), 0.09); // 有 NPC 的場景才啟用對話距離判斷。
} // 結束 NPC 距離判斷。
function getExploreInteraction() { // 依互動距離取得唯一允許的 NPC 或出口操作。
  if (gameState !== "explore" || hearts <= 0) return null; // 非探索狀態或血量歸零時不提供互動。
  if (isNearNpc() && !completedQuizzes[currentScene]) return "npc"; // 未完成問答時優先允許與 NPC 對話。
  if (getNextSceneKey() && isNearPortal()) return canLeaveCurrentScene() ? "portal" : "lockedPortal"; // 靠近右側出口時依通關狀態顯示傳送或鎖定。
  if (isNearNpc()) return "completedNpc"; // NPC 問答完成後只顯示前往出口的指引。
  return null; // 沒有靠近可互動物件時不顯示互動按鈕。
} // 結束探索互動類型判斷。
function drawPortal() { // 在場景出口繪製柔和閃爍的傳送光團。
  const nextScene = getNextSceneKey(); // 依固定順序查詢右側光團的唯一目的地。
  if (!nextScene) return; // 紅樹林為最終關卡，不顯示向右傳送光團。
  const portalUnlocked = canLeaveCurrentScene(); // 記錄目前關卡出口是否已依規則解鎖。
  const portalX = getPortalX(); // 取得傳送光點的水平位置。
  const portalY = height * 0.68; // 將傳送光團放在角色附近的畫面高度。
  const pulse = 1 + sin(frameCount * 0.08) * 0.12; // 計算傳送光團的呼吸閃爍比例。
  noStroke(); // 移除光團圖形外框。
  fill(110, 230, 255, 35); // 設定外層光暈顏色與透明度。
  ellipse(portalX, portalY, height * 0.22 * pulse, height * 0.22 * pulse); // 繪製傳送點外層光暈。
  fill(130, 245, 255, 90); // 設定內層光暈顏色與透明度。
  ellipse(portalX, portalY, height * 0.12 * pulse, height * 0.12 * pulse); // 繪製傳送點內層光暈。
  fill(225, 255, 255, 235); // 設定傳送點核心顏色。
  ellipse(portalX, portalY, height * 0.045, height * 0.045); // 繪製明亮的傳送點核心。
  fill(255, portalUnlocked ? 255 : 210, portalUnlocked ? 255 : 145); // 未完成問答時以較暗顏色表示出口鎖定。
  textAlign(CENTER, CENTER); // 將傳送點標籤置中。
  textSize(constrain(height * 0.022, 13, 22)); // 依畫布高度縮放提示字級。
  text(portalUnlocked ? `前往${sceneInfo[nextScene].name}` : "完成問答後解鎖", portalX, portalY + height * 0.15); // 顯示唯一下一關或出口解鎖條件。
} // 結束傳送點繪製函式。
function drawHud() { // 固定顯示玩家血量、場景名稱與互動提示。
  push(); // 儲存介面繪圖狀態。
  noStroke(); // 移除介面底框外線。
  fill(0, 0, 0, 145); // 設定半透明 HUD 底色。
  rect(12, 12, Math.min(width - 24, 230), 56, 12); // 繪製固定在左上角的血條底框。
  fill(255, 94, 122); // 設定剩餘愛心的顏色。
  textAlign(LEFT, CENTER); // 將血量文字靠左置中。
  textSize(constrain(height * 0.038, 23, 38)); // 依畫布尺寸調整愛心大小。
  text("♥".repeat(hearts) + "♡".repeat(3 - hearts), 24, 40); // 顯示三顆固定愛心與目前血量。
  fill(255); // 設定場景名稱文字顏色。
  textAlign(RIGHT, TOP); // 將場景名稱固定在右上角。
  textSize(constrain(height * 0.03, 17, 30)); // 依畫布尺寸調整場景名稱字級。
  text(sceneInfo[currentScene].name, width - 22, 20); // 繪製目前場景名稱。
  if (gameState === "explore" && hearts > 0) drawInteractionPrompt(); // 僅在探索狀態顯示可用互動提示。
  pop(); // 還原介面繪圖狀態。
} // 結束 HUD 繪製函式。
function drawInteractionPrompt() { // 在接近傳送點或 NPC 時顯示 E 鍵操作提示。
  let prompt = ""; // 建立目前畫面要顯示的互動提示。
  const interaction = getExploreInteraction(); // 取得目前唯一可執行的情境互動。
  const nextScene = getNextSceneKey(); // 取得固定順序中的下一個場景。
  if (interaction === "portal") prompt = isTouchLayout() ? `點擊右下方按鈕前往${sceneInfo[nextScene].name}` : `按 E 前往${sceneInfo[nextScene].name}`; // 依輸入裝置提示前往下一關。
  else if (interaction === "lockedPortal") prompt = `先完成${sceneInfo[currentScene].name}問答`; // 未通關時提示出口仍鎖定。
  else if (interaction === "npc") prompt = isTouchLayout() ? "點擊右下方按鈕開始對話" : `按 E 與${getNpcName()}對話`; // 依輸入裝置提示 NPC 對話操作。
  else if (interaction === "completedNpc") prompt = "本關已完成，請前往右側光團"; // 問答完成後指引玩家使用下一個出口。
  if (!prompt) return; // 沒有可互動目標時不繪製提示。
  const promptWidth = Math.min(width - 24, isTouchLayout() ? 440 : width * 0.56); // 依視窗寬度調整互動提示底框。
  const promptHeight = constrain(height * 0.065, 40, 52); // 依視窗高度設定互動提示底框高度。
  noStroke(); // 移除提示框外線。
  fill(0, 0, 0, 170); // 設定提示框半透明底色。
  rect(width / 2 - promptWidth / 2, height * 0.08, promptWidth, promptHeight, 12); // 在畫面上方中央繪製提示底框。
  fill(255); // 設定提示文字顏色。
  textAlign(CENTER, CENTER); // 將提示文字置中。
  textSize(constrain(height * 0.023, 14, 22)); // 依畫布高度調整提示字級。
  text(prompt, width / 2, height * 0.08 + promptHeight / 2, promptWidth - 20); // 顯示完整傳送或對話操作說明。
} // 結束互動提示繪製函式。
function getNpcName() { // 取得目前 NPC 顯示名稱。
  if (currentScene === "wharf") return "碼頭船長"; // 回傳船長名稱。
  if (currentScene === "grandma") return "老街阿婆"; // 回傳老街阿婆 NPC 名稱。
  return "紅樹林導覽員"; // 回傳紅樹林導覽員名稱。
} // 結束 NPC 名稱判斷。
function drawDialogue() { // 繪製 NPC 歡迎對話與確認操作提示。
  const box = drawModalBase(getNpcName()); // 繪製通用對話框並取得框線座標。
  const message = currentScene === "wharf" ? "歡迎登船，小志工！淡水河的潮水每天都在變，海裡也常漂來塑膠。先來回答我兩題，看看你懂不懂港灣！" : `歡迎來到${sceneInfo[currentScene].name}！準備好回答兩題，認識更多淡水河岸知識了嗎？`; // 使用船長指定台詞或其他場景的通用對話。
  fill(255); // 設定對話文字顏色。
  textAlign(LEFT, TOP); // 將對話內容靠左排列。
  textSize(constrain(height * 0.025, 15, 25)); // 依畫布高度調整對話字級。
  drawWrappedText(message, box.x + 24, box.y + 54, box.w - 48, constrain(height * 0.04, 22, 34)); // 依框寬換行繪製 NPC 對話。
  drawModalPrompt(isTouchLayout() ? "點擊畫面開始兩題問答" : "按 E 或 Enter 確認，立即開始兩題問答"); // 依輸入裝置提示確認對話的操作。
} // 結束 NPC 對話框繪製函式。
function drawQuestion() { // 繪製題目、選項與操作提示。
  const box = drawModalBase(`${getNpcName()}的問題`); // 繪製問答視窗底框與標題。
  optionHitAreas = []; // 清除上一畫格的選項點擊範圍。
  questionHintButtonArea = null; // 尚未完成版面計算前清除舊提示按鈕範圍。
  if (!currentQuestion || !quizState) { // 題目資料缺漏時不繪製錯誤狀態提示。
    console.warn("問答狀態缺少有效題目，已返回探索。"); // 僅在主控台記錄題目資料防呆狀況。
    gameState = "explore"; // 安全離開沒有可判分題目的問答狀態。
    return; // 不再繪製不存在的選項。
  } // 結束題目缺漏處理。
  fill(255); // 設定題目文字顏色。
  textAlign(LEFT, TOP); // 將題目靠左顯示。
  textSize(constrain(height * 0.026, 15, 26)); // 依畫布高度調整題目字級。
  const questionBottom = drawWrappedText(`${quizState.asked + 1}. ${currentQuestion.question}`, box.x + 24, box.y + 52, box.w - 48, constrain(height * 0.038, 22, 32)); // 自動換行繪製題目並取得題目下方位置。
  const buttonWidth = Math.min(box.w - 48, Math.max(190, width * 0.42)); // 依畫布寬度計算題目提示按鈕寬度。
  const buttonHeight = isTouchLayout() ? constrain(height * 0.07, 44, 58) : constrain(height * 0.055, 30, 44); // 觸控裝置加大提問按鈕的點擊範圍。
  const buttonY = questionBottom + 6; // 將提示按鈕放在題目文字正下方。
  questionHintButtonArea = { x: width / 2 - buttonWidth / 2, y: buttonY, w: buttonWidth, h: buttonHeight }; // 儲存提示按鈕位置供滑鼠點擊判斷。
  fill(39, 93, 111, 245); // 設定題目提示按鈕底色。
  stroke(255, 220, 145); // 設定題目提示按鈕邊框顏色。
  strokeWeight(2); // 設定題目提示按鈕邊框粗細。
  rect(questionHintButtonArea.x, questionHintButtonArea.y, questionHintButtonArea.w, questionHintButtonArea.h, 10); // 繪製角色專屬提問按鈕。
  noStroke(); // 移除提示按鈕文字外框。
  fill(255, 240, 190); // 設定提示按鈕文字顏色。
  textAlign(CENTER, CENTER); // 將提問按鈕文字置中。
  textSize(constrain(height * 0.02, 12, 18)); // 依畫布高度調整提問按鈕字級。
  text(`提問：${questionPromptNames[currentScene]}`, width / 2, buttonY + buttonHeight / 2); // 顯示目前關卡 NPC 的固定提示按鈕文字。
  let optionsStartY = buttonY + buttonHeight + height * 0.025; // 將選項起點放在按鈕下方並保留間距。
  if (hintExpanded && hintMessage && isNearNpc()) { // 僅在玩家主動展開且仍靠近 NPC 時顯示本題提示。
    fill(255, 232, 170); // 設定題目提示文字顏色。
    textAlign(LEFT, TOP); // 將題目提示靠左排列。
    textSize(constrain(height * 0.018, 12, 17)); // 依畫布高度調整題目提示字級。
    optionsStartY = drawWrappedText(`提示：${hintMessage}`, box.x + 24, optionsStartY, box.w - 48, constrain(height * 0.024, 15, 20)) + height * 0.01; // 顯示 hint 並依換行內容下移選項。
  } // 結束提示內容繪製。
  const optionRects = getOptionRects(currentQuestion.options.length, optionsStartY); // 依題目與提示實際高度取得選項位置。
  optionRects.forEach((area, index) => { // 逐一繪製可點選的選項。
    optionHitAreas.push(area); // 儲存選項範圍供滑鼠點擊使用。
    fill(41, 79, 99, 235); // 設定選項底色。
    stroke(166, 226, 238); // 設定選項邊框顏色。
    strokeWeight(2); // 設定選項邊框粗細。
    rect(area.x, area.y, area.w, area.h, 10); // 繪製選項按鈕。
    noStroke(); // 移除文字外框。
    fill(255); // 設定選項文字顏色。
    textAlign(LEFT, CENTER); // 將選項文字垂直置中。
    textSize(constrain(height * 0.021, 13, 21)); // 依畫布高度調整選項字級。
    text(`${index + 1}. ${currentQuestion.options[index]}`, area.x + 14, area.y + area.h / 2, area.w - 28); // 顯示編號與選項內容。
  }); // 結束選項繪製迴圈。
  drawModalPrompt(isTouchLayout() ? "點選答案作答" : "按 1–4 或點擊選項作答"); // 依輸入裝置提示答案操作。
} // 結束問答視窗繪製函式。
function getOptionRects(optionCount, startY) { // 依題目內容與視窗尺寸計算選項按鈕位置。
  const left = width * 0.09; // 設定選項區左側邊界。
  const top = Math.max(startY, height * 0.44); // 依題目與提示實際高度設定選項區上方位置。
  const gapX = width * 0.025; // 設定選項按鈕水平間距。
  const gapY = height * 0.018; // 設定選項按鈕垂直間距。
  const useSingleColumn = isTouchLayout() && width < 560 && height >= 560 && height > width; // 窄幅直向手機使用單欄版面以放大選項。
  const columns = useSingleColumn ? 1 : 2; // 依螢幕方向與尺寸選擇一欄或兩欄。
  const buttonWidth = useSingleColumn ? width * 0.82 : (width * 0.82 - gapX) / 2; // 直向手機加寬按鈕，其餘畫面維持雙欄。
  const buttonLeft = useSingleColumn ? width * 0.09 : left; // 單欄版面將選項置中排列。
  const rowCount = Math.max(1, Math.ceil(optionCount / columns)); // 依欄數計算選項所需列數。
  const minimumHeight = isTouchLayout() ? 44 : 28; // 觸控選項維持至少 44 像素點擊高度。
  const bottomLimit = height * (isTouchLayout() ? 0.88 : 0.83); // 依裝置版面為底部操作提示保留空間。
  const availableHeight = Math.max(minimumHeight, (bottomLimit - top - gapY * (rowCount - 1)) / rowCount); // 依可用高度計算每列按鈕高度。
  const buttonHeight = Math.max(minimumHeight, Math.min(height * 0.105, availableHeight)); // 依畫布尺寸與方向調整答案按鈕高度。
  return Array.from({ length: optionCount }, (_, index) => ({ x: buttonLeft + (index % columns) * (buttonWidth + gapX), y: top + Math.floor(index / columns) * (buttonHeight + gapY), w: buttonWidth, h: buttonHeight })); // 回傳每個選項的自適應畫布位置。
} // 結束選項位置計算。
function drawFeedback() { // 顯示答對答錯回饋與下一步操作。
  const box = drawModalBase("作答結果"); // 繪製回饋視窗底框。
  fill(hearts > 0 ? 255 : 255, hearts > 0 ? 255 : 215, hearts > 0 ? 255 : 215); // 依剩餘血量設定回饋文字顏色。
  textAlign(LEFT, TOP); // 將回饋文字靠左顯示。
  textSize(constrain(height * 0.03, 18, 30)); // 依畫布高度調整回饋字級。
  drawWrappedText(feedbackText, box.x + 24, box.y + 56, box.w - 48, constrain(height * 0.045, 25, 36)); // 自動換行繪製答題回饋。
  drawModalPrompt(hearts > 0 ? (isTouchLayout() ? "點擊畫面繼續" : "按 Enter 繼續") : "愛心已歸零"); // 依輸入裝置顯示後續操作或血量狀態。
} // 結束答題回饋繪製函式。
function drawGameOver() { // 愛心歸零時覆蓋畫面並顯示重新開始提示。
  push(); // 暫存畫布繪圖狀態。
  noStroke(); // 移除結束畫面遮罩外框。
  fill(0, 0, 0, 195); // 設定全畫面半透明遮罩。
  rect(0, 0, width, height); // 覆蓋整個遊戲畫面。
  fill(255, 225, 225); // 設定結束標題顏色。
  textAlign(CENTER, CENTER); // 將結束訊息置中。
  textSize(constrain(height * 0.06, 30, 58)); // 依畫布高度調整結束標題字級。
  text("冒險暫告一段落", width / 2, height * 0.43); // 顯示遊戲結束提示。
  textSize(constrain(height * 0.028, 16, 28)); // 調整重試說明字級。
  text("愛心已用完，按 R 或點擊畫面重新挑戰", width / 2, height * 0.54); // 顯示重試操作。
  pop(); // 還原結束畫面繪圖狀態。
} // 結束遊戲結束畫面繪製函式。
function drawVictory() { // 最終關完成後顯示通關結算並鎖定遊戲操作。
  push(); // 暫存畫布繪圖狀態。
  noStroke(); // 移除通關畫面遮罩外框。
  fill(0, 0, 0, 205); // 設定全畫面半透明結算遮罩。
  rect(0, 0, width, height); // 覆蓋整個遊戲畫面。
  fill(255, 232, 155); // 設定通關標題顏色。
  textAlign(CENTER, CENTER); // 將結算資訊置中。
  textSize(constrain(height * 0.065, 32, 64)); // 依畫布高度調整通關標題字級。
  text("恭喜完成河岸冒險！", width / 2, height * 0.36); // 顯示最終通關訊息。
  fill(255); // 設定結算成績文字顏色。
  textSize(constrain(height * 0.032, 18, 32)); // 依畫布高度調整成績文字字級。
  text(`答對 ${totalCorrectAnswers} / ${totalAnswered} 題，守護淡水河從你開始！`, width / 2, height * 0.49); // 顯示整趟冒險的答題結算。
  textSize(constrain(height * 0.026, 15, 25)); // 調整重新開始提示字級。
  text("按 R 或點擊畫面重新開始", width / 2, height * 0.61); // 顯示唯一可用的重啟操作。
  pop(); // 還原通關結算畫面繪圖狀態。
} // 結束通關結算畫面繪製函式。
function drawModalBase(title) { // 繪製固定於畫面上的對話或問答底框。
  const compactLandscape = isTouchLayout() && width > height; // 偵測直向空間不足的手機橫向版面。
  const box = { x: width * 0.06, y: height * (compactLandscape ? 0.07 : 0.24), w: width * 0.88, h: height * (compactLandscape ? 0.89 : 0.7) }; // 依方向調整互動框位置與高度。
  noStroke(); // 移除底框外線。
  fill(0, 0, 0, 205); // 設定深色半透明底框。
  rect(box.x, box.y, box.w, box.h, 18); // 繪製互動視窗底框。
  fill(255, 225, 160); // 設定視窗標題顏色。
  textAlign(LEFT, TOP); // 將標題靠左對齊。
  textSize(constrain(height * 0.03, 18, 30)); // 依畫布高度調整標題字級。
  text(title, box.x + 24, box.y + 16); // 繪製互動視窗標題。
  return box; // 回傳視窗座標供內容排版使用。
} // 結束互動視窗底框繪製。
function drawModalPrompt(prompt) { // 在互動視窗底部繪製操作說明。
  fill(210, 235, 245); // 設定操作提示文字顏色。
  textAlign(CENTER, CENTER); // 將操作提示置中。
  textSize(constrain(height * 0.019, 12, 19)); // 依畫布高度調整操作提示字級。
  text(prompt, width / 2, height * (isTouchLayout() ? 0.94 : 0.89)); // 依裝置尺寸調整操作提示位置並為觸控選項保留空間。
} // 結束操作提示繪製。
function drawWrappedText(content, x, y, maxWidth, lineHeight) { // 依可用寬度以中文字元換行。
  let line = ""; // 暫存目前正在組合的文字行。
  const characters = String(content).split(""); // 將文字拆成可逐字換行的字元陣列。
  characters.forEach((character) => { // 逐字測量並組合文字行。
    const candidate = line + character; // 建立加入下一字元後的候選文字。
    if (line && textWidth(candidate) > maxWidth) { // 超出可用寬度時換到下一行。
      text(line, x, y); // 繪製目前已完成的文字行。
      y += lineHeight; // 將繪製位置移至下一行。
      line = character; // 以當前字元開始新的一行。
    } else { // 尚未超出寬度時繼續累積文字。
      line = candidate; // 更新目前文字行內容。
    } // 結束寬度判斷。
  }); // 結束逐字換行處理。
  if (line) text(line, x, y); // 繪製最後一行文字。
  return y + lineHeight; // 回傳下一段文字可用的垂直位置。
} // 結束文字換行函式。
function drawStatusMessage() { // 顯示短暫的場景切換或問答完成提示。
  noStroke(); // 移除狀態提示外框。
  fill(0, 0, 0, 170); // 設定狀態提示底色。
  rect(width * 0.3, height * 0.12, width * 0.4, 48, 12); // 在畫面上方繪製提示底框。
  fill(255); // 設定狀態提示文字顏色。
  textAlign(CENTER, CENTER); // 將狀態提示文字置中。
  textSize(constrain(height * 0.023, 14, 22)); // 依畫布高度調整狀態文字字級。
  text(statusMessage, width / 2, height * 0.12 + 24); // 顯示狀態提示內容。
} // 結束狀態提示繪製。
function startNpcDialogue() { // 開啟目前場景 NPC 的對話狀態。
  gameState = "dialogue"; // 暫停探索移動並切換至 NPC 對話。
} // 結束 NPC 對話啟動。
function startQuiz() { // 初始化兩題問答並立即抽取第一題。
  quizState = { scene: currentScene, asked: 0, limit: quizQuestionCount, correct: 0, selectedIndices: new Set(), unavailable: false }; // 建立本回合答題進度與不重複索引。
  feedbackText = ""; // 清除前一次答題回饋。
  hintExpanded = false; // 問答開始時收合提示按鈕。
  hintMessage = ""; // 清除上一段對話留下的提示內容。
  loadNextQuestion(); // 立即抽出第一題並顯示問答介面。
} // 結束問答初始化。
function loadNextQuestion() { // 從目前場景題庫抽取尚未重複的題目。
  if (!quizState) return; // 問答進度缺漏時不繼續抽題。
  const question = pickQuestion(quizState.scene, quizState.selectedIndices); // 抽出一題有效且本回合未出現的題目。
  if (!question) { // 題庫缺漏、格式錯誤或有效題目不足時安全返回探索。
    currentQuestion = null; // 清除不存在的題目資料。
    console.warn(`${sceneInfo[quizState.scene].name}題庫沒有足夠的有效題目，已取消本回合。`); // 僅在主控台提示題目不足且不干擾畫面。
    quizState = null; // 清除無法完成的問答進度並避免誤解鎖關卡。
    hintExpanded = false; // 題庫不可用時收合提示介面。
    hintMessage = ""; // 清除無效題目的提示內容。
    gameState = "explore"; // 安全回到探索狀態且不標記關卡完成。
    return; // 不再處理無效題目。
  } // 結束題庫不足處理。
  currentQuestion = question; // 設定目前題目。
  hintExpanded = false; // 每次切換題目時重設提示展開狀態。
  hintMessage = currentQuestion.hint || "仔細閱讀題目，回想這一關的環境知識。"; // 將目前題目的 hint 綁定至提問按鈕。
  gameState = "question"; // 切換至作答狀態並暫停主角移動。
} // 結束抽題流程。
function pickQuestion(sceneKey, selectedThisQuiz) { // 隨機抽取尚未重複且格式正確的題目。
  const globalName = questionBankGlobals[sceneKey]; // 取得目前場景題庫的全域變數名稱。
  const bank = window[globalName]; // 從 window 讀取題庫陣列。
  if (!Array.isArray(bank) || bank.length === 0) return null; // 題庫不存在或為空時安全回傳無題目。
  const used = usedQuestionIndices[sceneKey]; // 取得此場景跨回合的已抽題目索引。
  let available = bank.map((_, index) => index).filter((index) => !used.has(index) && !selectedThisQuiz.has(index)); // 排除已抽過或本回合已選過的題目。
  if (available.length === 0) { // 題庫已抽完時檢查是否可重置後再次抽題。
    const remainingThisQuiz = bank.map((_, index) => index).filter((index) => !selectedThisQuiz.has(index)); // 排除本回合已選題目並建立重置候選。
    if (remainingThisQuiz.length === 0) return null; // 本回合沒有未使用題目時拒絕重複出題。
    used.clear(); // 只有跨回合抽完題庫時才重置已抽索引。
    available = remainingThisQuiz; // 使用重置後且不重複的候選題。
  } // 結束已抽題庫處理。
  while (available.length > 0) { // 逐一嘗試候選題直到找到有效題目。
    const choiceIndex = floor(random(available.length)); // 隨機選取一個候選索引位置。
    const bankIndex = available.splice(choiceIndex, 1)[0]; // 取出題庫中的實際題目索引並避免重試同題。
    used.add(bankIndex); // 將題目標記為此場景已抽過。
    const normalized = normalizeQuestion(bank[bankIndex]); // 將不同格式題目轉為統一且可判分的結構。
    if (normalized) { // 只有題目與答案皆有效時才進入問答。
      selectedThisQuiz.add(bankIndex); // 將本回合已使用索引加入防重複集合。
      return normalized; // 回傳有效題目。
    } // 結束題目有效性檢查。
    console.warn(`${sceneInfo[sceneKey].name}題庫第 ${bankIndex + 1} 題格式無效，已略過。`); // 明確記錄被略過的無效題目。
  } // 結束候選題目檢查。
  return null; // 沒有有效題目時回傳空值供呼叫端顯示提示。
} // 結束隨機抽題函式。
function normalizeQuestion(question) { // 統一處理陣列或物件型選項並檢查判分資料。
  if (!question || typeof question !== "object" || typeof question.question !== "string" || !question.question.trim()) return null; // 題目本體無效時拒絕載入。
  let rawOptions = []; // 建立統一選項來源陣列。
  if (Array.isArray(question.options)) rawOptions = question.options; // 支援字串陣列格式的選項。
  else if (question.options && typeof question.options === "object") rawOptions = Object.entries(question.options).map(([label, option]) => `${label}. ${option}`); // 支援 A、B、C、D 作為鍵的物件選項。
  const options = rawOptions.map((option) => typeof option === "string" ? option.trim() : option && typeof option.text === "string" ? option.text.trim() : ""); // 將每個選項標準化為文字但保留原始索引。
  if (options.length < 2 || options.some((option) => !option)) return null; // 選項不足或有空白時拒絕題目以避免答案索引錯位。
  let answerIndex = Number.isInteger(question.answerIndex) ? question.answerIndex : -1; // 優先讀取有效整數答案索引。
  if (answerIndex < 0 || answerIndex >= options.length) { // 缺少或超出範圍時改由 answer 欄位推導答案。
    const answer = question.answer; // 讀取可能使用字母或索引表示的答案值。
    if (typeof answer === "string" && /^[A-Z]$/i.test(answer.trim())) answerIndex = answer.trim().toUpperCase().charCodeAt(0) - 65; // 將 A、B、C、D 答案轉為從零開始的索引。
    else if (Number.isInteger(answer) || (typeof answer === "string" && /^\d+$/.test(answer.trim()))) answerIndex = Number(answer); // 僅將整數或非空數字字串答案轉成索引。
  } // 結束答案格式標準化。
  if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) return null; // 答案索引無效時拒絕題目以避免錯誤判分。
  return { id: question.id === undefined ? "" : String(question.id), question: question.question.trim(), options, answerIndex, hint: typeof question.hint === "string" ? question.hint : "" }; // 回傳統一題目格式、題目識別碼與安全提示字串。
} // 結束題目格式標準化函式。
function submitAnswer(optionIndex) { // 驗證選項索引、判分、播放音效並更新愛心。
  if (gameState !== "question" || !currentQuestion) return; // 非作答狀態或題目缺漏時忽略操作。
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= currentQuestion.options.length) return; // 無效選項不觸發判分或扣血。
  if (millis() - lastAnswerAt < 300) return; // 忽略短時間內的重複觸控或滑鼠點擊。
  lastAnswerAt = millis(); // 記錄作答時間以保護判分與扣血只執行一次。
  quizState.asked += 1; // 記錄本回合已作答題數。
  hintExpanded = false; // 作答後收合目前題目的提示。
  hintMessage = ""; // 作答後清除目前題目的提示內容。
  questionHintButtonArea = null; // 作答後清除舊提示按鈕的點擊範圍。
  totalAnswered += 1; // 累加整趟冒險已回答的題目數。
  if (optionIndex === currentQuestion.answerIndex) { // 選項索引與標準答案相同時判定答對。
    quizState.correct += 1; // 累計答對題數。
    totalCorrectAnswers += 1; // 累加通關結算的答對題數。
    feedbackText = "答對了！做得真棒！"; // 設定答對回饋。
    playFeedbackSound(true); // 在使用者作答互動後播放答對提示音。
  } else { // 選項錯誤時扣除一顆愛心。
    hearts = Math.max(0, hearts - 1); // 扣一顆愛心並確保血量不會低於零。
    feedbackText = "答錯了，扣除一顆愛心。"; // 設定答錯回饋文字。
    playFeedbackSound(false); // 在使用者作答互動後播放答錯提示音。
    if (hearts === 0) gameState = "gameover"; // 愛心歸零時立即鎖定操作並顯示結束畫面。
  } // 結束判分與血量更新。
  currentQuestion = null; // 清除目前題目以避免回饋期間重複作答。
  if (gameState !== "gameover") gameState = "feedback"; // 保留結束狀態，否則顯示答題回饋。
} // 結束答題與判分函式。
function toggleQuestionHint() { // 展開或收合目前題目的 NPC 提問提示。
  if (gameState !== "question" || !currentQuestion || !isNearNpc()) return; // 僅在有效問答期間且靠近 NPC 才能使用提示。
  if (millis() - lastHintToggleAt < 300) return; // 忽略短時間內的提示按鈕連點。
  lastHintToggleAt = millis(); // 記錄切換時間以避免誤觸重複展開或收合。
  hintExpanded = !hintExpanded; // 切換目前題目的提示展開狀態。
  if (hintExpanded) { // 展開提示時播放提示音效。
    hintMessage = currentQuestion.hint || "仔細閱讀題目，回想這一關的環境知識。"; // 顯示題庫 hint 或安全的通用提示。
    playNamedSound("hint"); // 在使用者點擊提問按鈕後播放提示音。
  } else { // 收合提示時清除題目提示內容。
    hintMessage = ""; // 清除已收合的提示文字。
  } // 結束提示展開狀態處理。
} // 結束題目提示切換函式。
function unlockAudio() { // 在第一個鍵盤或滑鼠互動後解鎖瀏覽器音訊。
  if (audioUnlocked) return Promise.resolve(true); // 已解鎖音訊時直接回報成功。
  if (typeof userStartAudio !== "function") return Promise.resolve(false); // p5.sound 不可用時交由原生音訊備援處理。
  try { // 捕捉瀏覽器拒絕啟用音訊時的明確錯誤。
    return Promise.resolve(userStartAudio()).then(() => { // 透過使用者手勢啟動 p5.sound 音訊情境。
      audioUnlocked = true; // 記錄音訊已成功解鎖。
      return true; // 通知呼叫端可以播放本機音檔。
    }).catch(() => { // 處理瀏覽器拒絕音訊啟動的狀況。
      return false; // 讓呼叫端改用原生 Web Audio API。
    }); // 結束音訊解鎖 Promise。
  } catch { // 捕捉音訊啟動函式同步擲出的錯誤。
    return Promise.resolve(false); // 讓呼叫端安全改用音訊備援。
  } // 結束音訊解鎖錯誤處理。
} // 結束音訊解鎖函式。
function playNamedSound(soundName) { // 優先播放本機音效檔，載入失敗時改用合成音效。
  unlockAudio().then((unlocked) => { // 確保音效只在使用者互動後播放。
    const sound = soundFiles[soundName]; // 取得指定功能的本機音效。
    if (unlocked && sound && sound.isLoaded()) { // 本機音效成功載入且音訊已解鎖時播放音檔。
      sound.stop(); // 停止同一音效先前尚未播放完的片段。
      sound.play(); // 播放專案內對應功能的本機音效。
      return; // 本機音效成功播放後不再執行合成備援。
    } // 結束本機音效可用性檢查。
    playSynthesizedSound(soundName); // 音檔缺漏、未載入或音效套件不可用時使用 Web Audio 合成。
  }).catch(() => { // 處理本機音檔播放發生的非預期錯誤。
    playSynthesizedSound(soundName); // 音檔播放失敗時立即改用 Web Audio 備援。
  }); // 結束本機音效播放處理。
} // 結束功能音效播放函式。
function playFeedbackSound(correct) { // 按答題結果選擇本機鞭炮或低音蜂鳴音效。
  playNamedSound(correct ? "correct" : "wrong"); // 優先播放專案內標註答對或答錯的音效。
} // 結束答題音效選擇。
function getFallbackAudioContext() { // 取得 p5.sound 或原生 Web Audio 音訊情境。
  if (typeof getAudioContext === "function") return getAudioContext(); // 優先重用 p5.sound 的音訊情境。
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext; // 取得標準或 Safari Web Audio 建構函式。
  if (!AudioContextConstructor) return null; // 瀏覽器無 Web Audio API 時安靜略過音效。
  try { // 保護音訊情境建立與恢復，不讓音效錯誤中斷遊戲。
    if (!fallbackAudioContext) fallbackAudioContext = new AudioContextConstructor(); // 首次使用時建立原生音訊情境。
    if (fallbackAudioContext.state === "suspended") fallbackAudioContext.resume().catch(() => {}); // 在使用者互動後嘗試恢復原生音訊。
  } catch { // 音訊 API 初始化失敗時靜默略過合成音效。
    return null; // 保留遊戲操作並安全忽略音效。
  } // 結束音訊情境防呆。
  return fallbackAudioContext; // 回傳可合成音效的音訊情境。
} // 結束音訊情境取得函式。
function playSynthesizedSound(soundName) { // 為缺漏或失敗的本機音效建立安全的 Web Audio 備援。
  const audioContext = getFallbackAudioContext(); // 取得可用音訊情境。
  if (!audioContext) return; // 音訊 API 不可用時結束播放且不影響遊戲。
  const soundSettings = { correct: { type: "sawtooth", from: 360, to: 1050, duration: 0.24 }, hint: { type: "sine", from: 420, to: 1100, duration: 0.38 }, wrong: { type: "square", from: 220, to: 85, duration: 0.32 }, transfer: { type: "triangle", from: 300, to: 850, duration: 0.3 } }; // 設定答對爆裂滑音、提示上升滑音、答錯低音與傳送滑音。
  const settings = soundSettings[soundName] || soundSettings.hint; // 使用對應音效設定並防止未知音效名稱造成錯誤。
  const startTime = audioContext.currentTime; // 取得合成音效開始時間。
  const oscillator = audioContext.createOscillator(); // 建立音調振盪器。
  const gain = audioContext.createGain(); // 建立音量包絡控制器。
  oscillator.type = settings.type; // 設定對應音效的波形。
  oscillator.frequency.setValueAtTime(settings.from, startTime); // 設定音效起始音高。
  oscillator.frequency.exponentialRampToValueAtTime(settings.to, startTime + settings.duration); // 依音效類型滑升或滑降頻率。
  gain.gain.setValueAtTime(0.0001, startTime); // 以極低音量開始以避免爆音。
  gain.gain.exponentialRampToValueAtTime(soundName === "wrong" ? 0.11 : 0.16, startTime + 0.015); // 快速提升音量並降低錯誤提示音強度。
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + settings.duration); // 在指定時間平順淡出音效。
  oscillator.connect(gain); // 將音調輸出接至音量控制器。
  gain.connect(audioContext.destination); // 將合成音效送至瀏覽器音訊輸出。
  oscillator.start(startTime); // 開始播放合成音效。
  oscillator.stop(startTime + settings.duration + 0.01); // 自動停止合成音效。
  if (soundName === "correct") playFirecrackerNoise(audioContext, startTime); // 答對時加上短促雜訊爆裂聲模擬鞭炮煙火。
} // 結束 Web Audio 合成備援。
function playFirecrackerNoise(audioContext, startTime) { // 以快速衰減白噪音合成短促鞭炮爆裂聲。
  const duration = 0.16; // 設定鞭炮雜訊長度。
  const sampleCount = Math.floor(audioContext.sampleRate * duration); // 計算單聲道雜訊取樣數量。
  const noiseBuffer = audioContext.createBuffer(1, sampleCount, audioContext.sampleRate); // 建立鞭炮雜訊音訊緩衝區。
  const noiseSamples = noiseBuffer.getChannelData(0); // 取得可寫入的雜訊取樣陣列。
  for (let index = 0; index < sampleCount; index += 1) noiseSamples[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / sampleCount, 3); // 產生快速衰減的煙火爆裂波形。
  const noiseSource = audioContext.createBufferSource(); // 建立播放鞭炮雜訊的音源。
  const noiseGain = audioContext.createGain(); // 建立鞭炮雜訊音量控制器。
  noiseSource.buffer = noiseBuffer; // 將雜訊緩衝區指定給播放音源。
  noiseGain.gain.setValueAtTime(0.35, startTime); // 設定爆裂聲起始音量。
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration); // 快速淡出爆裂聲。
  noiseSource.connect(noiseGain); // 將雜訊音源連接至音量控制器。
  noiseGain.connect(audioContext.destination); // 將鞭炮雜訊送至音訊輸出。
  noiseSource.start(startTime); // 播放鞭炮爆裂聲。
  noiseSource.stop(startTime + duration); // 自動停止鞭炮雜訊。
} // 結束鞭炮雜訊合成。
function advanceAfterFeedback() { // 依本回合答題進度載入下一題或返回探索。
  if (!quizState) { // 沒有問答回合時避免讀取不存在的進度。
    gameState = "explore"; // 安全返回探索狀態。
    return; // 結束無回合的防呆處理。
  } // 結束回合狀態檢查。
  if (quizState.unavailable) { // 題庫缺漏或有效題數不足時離開回饋畫面。
    quizState = null; // 清除無法完成的問答回合。
    currentQuestion = null; // 確保不保留無效題目。
    gameState = "explore"; // 返回場景探索。
    return; // 結束題庫不足的回合處理。
  } // 結束題庫不足分支。
  if (quizState.asked >= quizState.limit) { // 回合題數完成時記錄完成狀態。
    const finishedScene = quizState.scene; // 在清除進度前記錄完成問答的場景。
    completedQuizzes[finishedScene] = true; // 記錄此場景的問答已完成並解鎖下一關。
    statusMessage = `完成${sceneInfo[finishedScene].name}問答：答對 ${quizState.correct} 題`; // 顯示本關答題成績。
    statusUntil = millis() + 3200; // 設定成績提示顯示期限。
    quizState = null; // 清除已完成的問答回合資料。
    hintMessage = ""; // 通關後清除本關提示內容。
    if (finishedScene === "mangrove") gameState = "victory"; // 完成最終關紅樹林問答後鎖定遊戲並顯示結算。
    else gameState = "explore"; // 其他關卡完成後返回探索以使用右側出口。
    return; // 結束完成回合處理。
  } // 結束題數完成判斷。
  loadNextQuestion(); // 尚有題目時載入下一題。
} // 結束回饋後續處理。
function transitionScene() { // 使用目前出口切換到下一個場景。
  const targetScene = getNextSceneKey(); // 依固定關卡順序取得唯一允許前往的目的地。
  if (!targetScene || !canLeaveCurrentScene()) return; // 最終關不可離開，未通關時也不可跳關。
  playNamedSound("transfer"); // 使用本機傳送音效或 Web Audio 合成備援。
  currentScene = targetScene; // 切換目前場景資料。
  playerX = width * sceneInfo[targetScene].spawnX; // 將主角放在新場景的入口側。
  facingDirection = 1; // 讓主角由左側入口面向新場景內部。
  hintExpanded = false; // 場景切換時收合任何尚未關閉的題目提示。
  hintMessage = ""; // 傳送後清除上一關 NPC 的提示文字。
  statusMessage = `已抵達${sceneInfo[targetScene].name}`; // 設定場景切換提示。
  statusUntil = millis() + 2200; // 設定場景提示的顯示期限。
} // 結束場景切換函式。
function handleExploreKey() { // 在探索狀態處理傳送與 NPC 對話。
  const interaction = getExploreInteraction(); // 依互動距離取得唯一允許的操作。
  if (interaction === "portal") transitionScene(); // 只有本關完成後才能傳送至固定順序的下一關。
  else if (interaction === "npc") startNpcDialogue(); // 靠近尚未完成問答的 NPC 時開啟對話。
  else if (interaction === "lockedPortal") { // 出口尚未解鎖時保留提示並阻止跳關。
    statusMessage = `請先完成${sceneInfo[currentScene].name}問答`; // 明確顯示出口鎖定原因。
    statusUntil = millis() + 2200; // 設定鎖定提示的顯示時間。
  } else if (interaction === "completedNpc") { // 本關問答已完成時不允許重複觸發或逆向移動。
    statusMessage = "本關已完成，請前往右側光團繼續冒險"; // 指引玩家依序前往下一關。
    statusUntil = millis() + 2200; // 設定通關引導提示時間。
  } // 結束已完成 NPC 互動處理。
} // 結束探索互動處理。
function keyPressed() { // 依目前遊戲狀態處理鍵盤互動並阻止方向鍵捲動頁面。
  const pressedKey = typeof key === "string" ? key.toLowerCase() : ""; // 將按鍵字元轉小寫供快捷鍵比對。
  unlockAudio(); // 使用者第一次按鍵時解鎖本機音效與 Web Audio 備援。
  if (gameState === "gameover" || gameState === "victory") { // 遊戲結束或通關後鎖定所有操作。
    if (pressedKey === "r") restartGame(); // 按 R 從起點重新開始冒險。
    if (keyCode === LEFT_ARROW || keyCode === RIGHT_ARROW) return false; // 結束畫面時仍阻止方向鍵捲動頁面。
    return; // 結束畫面僅允許重新開始。
  } // 結束遊戲結束狀態處理。
  if (gameState === "question") { // 問答期間只接受有效選項作答。
    if (/^[1-4]$/.test(pressedKey)) submitAnswer(Number(pressedKey) - 1); // 按 1 到 4 直接選擇對應選項。
  } else if (gameState === "dialogue") { // NPC 對話期間等待確認。
    if (pressedKey === "e" || keyCode === ENTER || keyCode === RETURN) startQuiz(); // 按 E 或 Enter 立即抽題。
  } else if (gameState === "feedback") { // 答題回饋期間等待下一步操作。
    if (keyCode === ENTER || keyCode === RETURN || pressedKey === "e") advanceAfterFeedback(); // 按 Enter 或 E 繼續下一題或返回場景。
  } else if (gameState === "explore" && hearts > 0 && pressedKey === "e") { // 探索狀態且血量有效時處理 E 鍵互動。
    handleExploreKey(); // 依距離傳送或開啟 NPC 對話。
  } // 結束目前遊戲狀態的鍵盤操作。
  if (keyCode === LEFT_ARROW || keyCode === RIGHT_ARROW) return false; // 防止左右方向鍵觸發瀏覽器捲動。
} // 結束鍵盤事件處理。
function mousePressed() { // 支援滑鼠點選題目選項與互動確認。
  unlockAudio(); // 使用者第一次點擊時解鎖本機音效與 Web Audio 備援。
  if (gameState === "gameover" || gameState === "victory") { // 結束或通關畫面點擊都可重新開始。
    restartGame(); // 重新初始化冒險狀態。
    return; // 結束結束畫面點擊處理。
  } // 結束遊戲結束狀態點擊處理。
  if (gameState === "question" && questionHintButtonArea && mouseX >= questionHintButtonArea.x && mouseX <= questionHintButtonArea.x + questionHintButtonArea.w && mouseY >= questionHintButtonArea.y && mouseY <= questionHintButtonArea.y + questionHintButtonArea.h) { // 點擊問答題目下方的 NPC 提問按鈕。
    toggleQuestionHint(); // 展開或收合目前題目的 hint。
    return; // 避免按鈕點擊誤選答案。
  } // 結束提問按鈕點擊判斷。
  if (gameState === "dialogue") { // 對話框點擊等同確認對話。
    startQuiz(); // 立即開始兩題問答。
    return; // 結束對話框點擊處理。
  } // 結束對話狀態點擊處理。
  if (gameState === "feedback") { // 回饋框點擊等同按下繼續。
    if (millis() - lastAnswerAt < 420) return; // 防止答題連點的第二次觸控誤跳過回饋。
    advanceAfterFeedback(); // 載入下一題或返回探索。
    return; // 結束回饋狀態點擊處理。
  } // 結束回饋狀態點擊處理。
  if (gameState === "question") { // 問答期間檢查滑鼠是否點到有效選項。
    const selectedIndex = optionHitAreas.findIndex((area) => mouseX >= area.x && mouseX <= area.x + area.w && mouseY >= area.y && mouseY <= area.y + area.h); // 尋找滑鼠所在的選項按鈕。
    if (selectedIndex >= 0) submitAnswer(selectedIndex); // 點擊有效選項時提交答案。
  } // 結束選項點擊判斷。
} // 結束滑鼠事件處理。
function restartGame() { // 重設愛心、場景、問答進度與玩家位置。
  hearts = 3; // 恢復三顆愛心。
  currentScene = "station"; // 返回捷運站起始場景。
  playerX = width * 2 / 3; // 將主角重設到畫布寬度三分之二處。
  facingDirection = 1; // 將主角重設為面向右側。
  gameState = "explore"; // 回到探索狀態。
  currentQuestion = null; // 清除目前題目。
  quizState = null; // 清除問答進度。
  hintExpanded = false; // 重新開始時確保題目提示為收合狀態。
  hintMessage = ""; // 清除 NPC 提示文字。
  completedQuizzes = { wharf: false, grandma: false, mangrove: false }; // 清除各場景問答完成狀態。
  usedQuestionIndices = { wharf: new Set(), grandma: new Set(), mangrove: new Set() }; // 重設隨機不重複抽題紀錄。
  totalAnswered = 0; // 重設整趟冒險的作答題數。
  totalCorrectAnswers = 0; // 重設整趟冒險的答對題數。
  statusMessage = "新的冒險開始了！"; // 顯示重新開始提示。
  statusUntil = millis() + 2200; // 設定重新開始提示顯示期限。
} // 結束遊戲重設函式。
function windowResized() { // 視窗尺寸變更時同步重設畫布並保留主角相對位置。
  const previousWidth = width; // 在畫布調整前記錄原始寬度。
  const relativeX = previousWidth > 0 ? playerX / previousWidth : 2 / 3; // 記錄主角相對於舊畫布的水平位置。
  resizeCanvas(windowWidth, windowHeight); // 將畫布調整為新的瀏覽器視窗尺寸。
  playerX = constrain(relativeX * width, getPlayerMaxFrameWidth() * getPlayerScale() / 2, width - getPlayerMaxFrameWidth() * getPlayerScale() / 2); // 維持相對位置並依縮放後角色寬度限制邊界。
  updateTouchControls(); // 依新畫面尺寸或方向更新手機控制器顯示。
} // 結束視窗縮放處理。
