const { createApp, ref, reactive, computed, onMounted } = Vue;

createApp({
  setup() {
    // ── 状态定义 ────────────────────────────────────────
    const isLoggedIn = ref(false);
    const loginKey = ref('');
    const rememberKey = ref(true);
    const loginError = ref('');
    const isVerifying = ref(false);
    
    const points = ref(99999);
    const balanceText = ref('99999 点');
    const currentTab = ref('draw');
    const mobileMenuOpen = ref(false);
    const activePromptTab = ref('prompt'); // 提示词选项卡：artist/prompt/negative（默认显示提示词）
    const darkMode = ref(false); // 新增：暗黑模式
    const batchMode = ref(false); // 新增：批量生成模式
    const batchCount = ref(4); // 新增：批量数量
    const autoGenMode = ref(false); // 新增：连续生成模式
    const autoGenRunning = ref(false); // 新增：连续生成运行中
    let autoGenStopFlag = false; // 连续生成停止标志
    const genCounter = ref(0); // 生成计数器
    const customSize = ref(false); // 自定义尺寸开关
    const sizePreset = ref('832x1216'); // 当前选中的预设尺寸
    const autoQualityTags = ref(true); // 质量词预设开关
    
    // 生图参数
    const drawParams = reactive({
      prompt: '',
      artist: '',
      negativePrompt: 'nsfw, lowres, bad anatomy, bad hands, text, error, missing fingers, extra digit, fewer digits, cropped, worst quality, low quality, normal quality, jpeg artifacts, signature, watermark, username, blurry',
      model: 'nai-diffusion-4-5-full',
      width: 832,
      height: 1216,
      steps: 23,
      scale: 5.0,
      cfg_rescale: 0.0,
      sampler: 'k_euler_ancestral',
      noiseSchedule: 'karras',
      seed: null,
      smea: false,
      smeaDyn: false,
      varietyPlus: false,
      
      // 参考图 (Vibe)
      vibeRefs: [], // [{ image: null, strength: 0.6, extraction: 1.0, enabled: true }]
      vibeStandardize: true,
      
      // 角色参考 (Character)
      characterRefs: [],
      
      // 精准参考 (Precise)
      preciseImage: null,
      preciseStrength: 1.0,
      preciseFidelity: 0.5,
      preciseType: '角色 & Style',
      
      // 图生图 (Img2Img)
      img2imgImage: null,
      img2imgStrength: 0.7,
      img2imgNoise: 0.0
    });
    
    // Banana 生图参数 (极简模式)
    const bananaParams = reactive({
      prompt: '',
      negative: '',
      aspectRatio: '1:1',
      model: 'default',
      size: '1024x1024'
    });
    const bananaGenerating = ref(false);
    const bananaImage = ref(null);
    
    // 随机背景
    const loginBgUrl = ref('https://t.alcy.cc/ycy?' + Date.now());

    // 生图控制与结果
    const currentImage = ref(null);
    const generating = ref(false);
    const loadingTip = ref('正在链接 NovelAI 魔法池...');
    const resultParams = ref({});
    const zoomImageUrl = ref(null);
    const translating = ref(false);

    // 互动游戏变量
    const niniHits = ref(0);
    const niniIsHit = ref(false);
    const hitParticles = ref([]);
    let particleIdCounter = 0;

    // 历史与资源数据
    const historyRecords = ref([]);
    const artists = ref([]);
    const artistSearchQuery = ref('');
    const selectedArtistCategory = ref('全部');
    
    const stylePresets = ref([]);
    const selectedStylePreset = ref('');
    const negativePresets = ref([]);
    const selectedNegativePreset = ref('');
    
    const characters = ref([]);
    const characterSearchQuery = ref('');
    const selectedGame = ref('全部');
    
    // 元数据解析
    const parsedMetadata = ref(null);
    const metadataPreviewUrl = ref(null);
    
    // Nini绘图 站点默认配置（如需修改请编辑 data/json/siteConfig.json）
    const siteConfig = ref({
      siteTitle: 'Nini绘图',
      loginTitle: '哼，你终于回来啦！',
      loginSubtitle: '才、才不是一直在等你呢！快登录啦！(。-`ω´-)',
      qqGroupNumber: '',
      qqGroupUrl: ''
    });

    // ── 常量与预设 ──────────────────────────────────────
    const resolutionPresets = [
      {
        groupName: '标准图',
        options: [
          { name: '竖图 (832x1216)', w: 832, h: 1216, cost: 1 },
          { name: '横图 (1216x832)', w: 1216, h: 832, cost: 1 },
          { name: '方图 (1024x1024)', w: 1024, h: 1024, cost: 1 }
        ]
      },
      {
        groupName: '大图',
        options: [
          { name: '大竖图 (1024x1536)', w: 1024, h: 1536, cost: 85 },
          { name: '大横图 (1536x1024)', w: 1536, h: 1024, cost: 85 },
          { name: '大方图 (1472x1472)', w: 1472, h: 1472, cost: 85 }
        ]
      },
      {
        groupName: '宽图',
        options: [
          { name: '超高图 (1088x1920)', w: 1088, h: 1920, cost: 110 },
          { name: '超宽图 (1920x1088)', w: 1920, h: 1088, cost: 110 }
        ]
      },
      {
        groupName: '小图',
        options: [
          { name: '小竖图 (512x768)', w: 512, h: 768, cost: 1 },
          { name: '小横图 (768x512)', w: 768, h: 512, cost: 1 },
          { name: '小方图 (640x640)', w: 640, h: 640, cost: 1 }
        ]
      }
    ];

    const artistCategories = ['全部', '日系动漫', '写实唯美', '国风插画', '奇幻插画', '色调光影'];
    const gameCategories = ['全部', '原神', '星穹铁道', '碧蓝档案', '碧蓝航线', '明日方舟', '崩坏3'];

    const loadingTips = [
      '正在构思画面布局...',
      '正在调配奇妙的二次元色彩...',
      '正在渲染细腻的光影质感...',
      '正在注入神秘的 NovelAI 魔法...',
      '正在精细雕琢角色面部与手指...',
      '即将为您呈现精美绝伦的艺术画作...'
    ];

    const bananaLoadingTips = [
      '正在连接 Banana 极简通道...',
      '正在解析参数配置...',
      '正在生成高解析度图像纹理...',
      'Banana 魔法正在注入...',
      '即将展现最终画面效果...'
    ];

    // ---------------- Banana 生成逻辑 ----------------
    const generateBanana = async () => {
      if (!bananaParams.prompt.trim()) {
        alert('请输入正向提示词！');
        return;
      }

      const token = localStorage.getItem('token');
      if (!token) {
        alert('请先登录以获取凭证！');
        return;
      }

      bananaGenerating.value = true;
      bananaImage.value = null;
      
      let tipIndex = 0;
      loadingTip.value = bananaLoadingTips[0];
      const bananaTipInterval = setInterval(() => {
        tipIndex = (tipIndex + 1) % bananaLoadingTips.length;
        loadingTip.value = bananaLoadingTips[tipIndex];
      }, 5000);

      try {
        const response = await fetch('/api/banana/generate', {
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ' + token,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            prompt: bananaParams.prompt,
            aspectRatio: bananaParams.aspectRatio,
            negative: bananaParams.negative,
            size: bananaParams.size
          })
        });

        const data = await response.json();
        if (data.success && data.image) {
          bananaImage.value = data.image;
          autoSaveImage(data.image, { prompt: bananaParams.prompt });
          autoDownloadImage(data.image, { prompt: bananaParams.prompt });
          // 出图成功后刷新余额显示
          refreshUserProfile();
        } else {
          throw new Error(data.error || '未收到图片数据');
        }
      } catch (err) {
        console.error('Banana generation failed:', err);
        alert('生成失败: ' + err.message);
      } finally {
        clearInterval(bananaTipInterval);
        bananaGenerating.value = false;
      }
    };

    // ── 计算属性 ────────────────────────────────────────

    // 当前是否 V5 模型（官方 V5 暂未开通 氛围转移/角色参考，前端禁用入口并在生成时兜底拦截）
    const isV5 = computed(() => drawParams.model && String(drawParams.model).startsWith('nai-diffusion-5'));

    // ── 计费标准：从 9527 /api/pricing 透传，前端不写死 ──
    // 拉取失败时回退默认值（与线上一致的兜底），加载成功后自动重算
    // ⚠️ 这里是「接口没回来时」的兜底值，必须与 9527 后端 get_pricing_table() 的默认一致；
    // 正常情况下一律以 /api/pricing 透传为准（loadPricing 会覆盖）。
    const pricing = reactive({
      v5: { base: 10, large: 85, xlarge: 110 },
      non_v5: { base_free: 1, base_large: 85, base_xlarge: 110 },
      addons: { vibe_miss: 5, vibe_hit: 1, precise_reference: 10, other_reference: 10, img2img: 1, multi_character: 1 },
      banana: { standard: 10, hd: 20 }
    });
    async function loadPricing() {
      try {
        const res = await fetch('/api/pricing');
        const json = await res.json();
        if (json && json.status === 'success' && json.data) {
          Object.assign(pricing, json.data);
        }
      } catch (e) {
        console.error('加载计费标准失败，使用默认值', e);
      }
    }
    loadPricing();

    // 计费说明 tooltip 文本（computed，避免在 index.html 模板里写复杂模板字符串引发兼容问题）
    const tips = computed(() => {
      const a = pricing.addons || {};
      const b = pricing.banana || { standard: 10, hd: 20 };
      const v5 = pricing.v5 || {};
      return {
        img2img: `以原图为基础，AI 会根据您的提示词在原图结构上进行重绘。\n\n💰 消耗规则：在基础生成点数上额外 +${a.img2img ?? 1} 点/张`,
        vibe: `将参考图的光影、色彩和整体氛围完美迁移到新生成的图像中。\n\n支持：上传参考图提取特征 / 导入 .naiv4vibe 文件 / 导出 VB 分享\n\n💰 消耗规则：\n• 未提取参考图：出图时自动提取，额外 +${a.vibe_miss ?? 5} 点/张\n• 已提取/已导入：额外 +${a.vibe_hit ?? 1} 点/张（免编码费）\n• 提取特征 / 导出 VB：按实际调用，未命中 +${a.vibe_miss ?? 5} 点、命中 +${a.vibe_hit ?? 1} 点\n\n⚠️ 仅 Nai 4.5 及以下模型可用，Nai 5 官方暂未开通`,
        multi_char: `分别对画面中的不同角色设定独立的正向与负向特征，实现精准的多人同框绘制。\n\n💰 消耗规则：在基础生成点数上额外 +${a.multi_character ?? 1} 点/张`,
        precise: `上传角色参考图，让 AI 严格遵循图中人物的姿势、轮廓或画风进行生成。\n\n💰 消耗规则：在基础生成点数上额外 +${a.precise_reference ?? 10} 点/张\n\n⚠️ 仅 Nai 4.5 及以下模型可用，Nai 5 官方暂未开通`,
        banana_standard: `消耗 ${b.standard ?? 10} 次`,
        banana_hd: `消耗 ${b.hd ?? 20} 次`,
      };
    });

    // ── 生成模型清单：单价一律来自 /api/pricing 透传，不写死数字 ──
    const MODEL_LIST = [
      { value: 'nai-diffusion-5-full', label: 'Nai 5 完整版 (最新)' },
      { value: 'nai-diffusion-5-curated', label: 'Nai 5 精选版 (推荐直播)' },
      { value: 'nai-diffusion-4-5-full', label: 'Nai 4.5 完整版' },
      { value: 'nai-diffusion-4-5-curated-preview', label: 'Nai 4.5 精选预览版' },
      { value: 'nai-diffusion-4-full', label: 'Nai 4 完整版' },
      { value: 'nai-diffusion-4-curated-preview', label: 'Nai 4 精选预览版' },
      { value: 'nai-diffusion-3-standard', label: 'Nai 3 标准模型' },
      { value: 'nai-diffusion-furry-3', label: 'Nai 3 Furry模型' }
    ];

    // 每个模型在「常规图」下的单价（后端只分 V5 档 / 非 V5 档两档）
    const modelOptions = computed(() => {
      const v5Base = (pricing.v5 && pricing.v5.base) || 10;
      const nvBase = (pricing.non_v5 && pricing.non_v5.base_free) || 1;
      return MODEL_LIST.map(function (m) {
        const v5m = m.value.indexOf('nai-diffusion-5') === 0;
        const price = v5m ? v5Base : nvBase;
        return {
          value: m.value,
          label: m.label,
          isV5: v5m,
          price: price,
          text: m.label + ' · ' + price + ' 点/张'
        };
      });
    });

    // 当前选中的模型（下拉标签右侧的计费徽章用）
    const currentModelOption = computed(() => {
      const hit = modelOptions.value.find(function (o) { return o.value === drawParams.model; });
      if (hit) return hit;
      return { value: drawParams.model, label: drawParams.model, isV5: !!isV5.value, price: 0, text: drawParams.model };
    });

    // 根据当前参数计算预估扣费
    // ⚠️ 口径严格对齐 9527 后端 dispatcher.calculate_cost_from_payload()，三处容易写错：
    //   ① V5 分支是「提前 return」，**完全不叠加任何附加费**（连图生图的 +1 都不加）
    //   ② 氛围参考 = 未命中 ×5/张 + 命中「包干」+1，不是每张都 +1
    //   ③ 单次请求 n_samples 恒为 1；狂暴模式是多次独立请求，所以按钮上再 × 张数
    //   所有价格数字来自 /api/pricing 透传，改价自动跟随。
    const estimatedCost = computed(() => {
      const v5p = pricing.v5 || {};
      const nvp = pricing.non_v5 || {};
      const a = pricing.addons || {};
      const pixels = (drawParams.width || 0) * (drawParams.height || 0);
      const freeStd = pixels <= 1048576 && (drawParams.steps || 0) <= 28;

      // ① V5：早返回，无附加费
      if (isV5.value) {
        if (freeStd) return v5p.base || 10;
        return pixels > 1572864 ? (v5p.xlarge || 110) : (v5p.large || 85);
      }

      let cost = freeStd
        ? (nvp.base_free || 1)
        : (pixels > 1572864 ? (nvp.base_xlarge || 110) : (nvp.base_large || 85));

      // ② 氛围参考：未命中按张、命中包干
      let vibeMiss = 0;
      let vibeHit = 0;
      (drawParams.vibeRefs || []).forEach(function (v) {
        if (!v.image || !v.enabled) return;
        if (v.tensor || v.cacheHit) vibeHit++; else vibeMiss++;
      });
      cost += vibeMiss * (a.vibe_miss || 5);
      if (vibeHit > 0) cost += (a.vibe_hit || 1);

      if (drawParams.preciseImage) cost += (a.precise_reference || 10);
      if (drawParams.img2imgImage) cost += (a.img2img || 1);

      // 多角色：只有真的会下发 char_captions（正/负向非空）才计费，与后端一致
      const validChars = (drawParams.characterRefs || []).filter(function (c) {
        return (c.prompt && c.prompt.trim() !== '') || (c.negativePrompt && c.negativePrompt.trim() !== '');
      });
      if (validChars.length > 0) cost += (a.multi_character || 1);

      return cost;
    });

    const bananaCostBasedOnSize = computed(() => {
      const p = pricing.banana || { standard: 10, hd: 20 };
      return bananaParams.size === '2048x2048' ? p.hd : p.standard;
    });

    const pointsDisplay = computed(() => {
      return balanceText.value;
    });

    // 过滤画师
    const filteredArtists = computed(() => {
      let result = artists.value;
      
      // 类别过滤
      if (selectedArtistCategory.value !== '全部') {
        result = result.filter(a => a.category === selectedArtistCategory.value);
      }
      
      // 搜索过滤
      if (artistSearchQuery.value.trim()) {
        const q = artistSearchQuery.value.toLowerCase().trim();
        result = result.filter(a => 
          a.name.toLowerCase().includes(q) || 
          (a.nameCn && a.nameCn.toLowerCase().includes(q))
        );
      }
      
      return result;
    });

    // 过滤角色
    const filteredCharacters = computed(() => {
      let result = characters.value;
      
      // 游戏分类过滤
      if (selectedGame.value !== '全部') {
        result = result.filter(c => c.game === selectedGame.value);
      }
      
      // 搜索过滤
      if (characterSearchQuery.value.trim()) {
        const q = characterSearchQuery.value.toLowerCase().trim();
        result = result.filter(c => 
          c.name.toLowerCase().includes(q) || 
          c.englishName.toLowerCase().includes(q)
        );
      }
      
      return result;
    });

    // ── 挂载函数 ────────────────────────────────────────
    onMounted(() => {
      loadSiteConfig();
      checkSavedLogin();
      loadStaticData();
      initDarkMode();
      restoreAutoSave();
      loadMetadataRecords();
      // Ctrl+V 粘贴图片 → 弹出「你想对这张图片做什么」选择窗
      window.addEventListener('paste', onImageIntentPaste);
      // 拖到页面空白处：不让浏览器直接打开图片，并同样唤起选择窗
      window.addEventListener('dragover', onGlobalDragOver);
      window.addEventListener('drop', onGlobalDrop);
      window.addEventListener('dragleave', onGlobalDragLeave);
    });

    // ── 暗黑模式 ────────────────────────────────────────
    function initDarkMode() {
      const saved = localStorage.getItem('dark_mode');
      if (saved !== null) {
        darkMode.value = saved === 'true';
      } else {
        darkMode.value = window.matchMedia('(prefers-color-scheme: dark)').matches;
      }
      applyDarkMode();
    }
    
    function toggleDarkMode() {
      darkMode.value = !darkMode.value;
      localStorage.setItem('dark_mode', darkMode.value.toString());
      applyDarkMode();
    }
    
    function applyDarkMode() {
      if (darkMode.value) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }

    // ── 核心业务逻辑 ─────────────────────────────────────
    
    // 加载站点配置
    async function loadSiteConfig() {
      try {
        const res = await fetch('/data/json/siteConfig.json');
        if (res.ok) {
          const cfg = await res.json();
          siteConfig.value = { ...siteConfig.value, ...cfg };
          document.title = cfg.siteTitle || '妮妮绘图';
        }
      } catch (e) {
        console.warn('加载站点配置失败', e);
      }
    }

    // 检查已记住的登录密钥
    async function checkSavedLogin() {
      const savedKey = localStorage.getItem('saved_key');
      if (savedKey) {
        loginKey.value = savedKey;
        isVerifying.value = true;
        try {
          const res = await fetch('/api/verify', {
            headers: { 'Authorization': 'Bearer ' + savedKey }
          });
          const data = await res.json();
          if (res.ok) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            points.value = data.user.points;
            balanceText.value = data.balance;
            isLoggedIn.value = true;
            loadHistory();
          } else {
            localStorage.removeItem('saved_key');
          }
        } catch (e) {
          console.error('自动登录校验失败', e);
        } finally {
          isVerifying.value = false;
        }
      }
    }

    // 登录动作
    async function performLogin() {
      const key = loginKey.value.trim();
      if (!key) {
        loginError.value = '请先输入 API 密钥';
        return;
      }
      
      isVerifying.value = true;
      loginError.value = '';
      
      try {
        const res = await fetch('/api/verify', {
          headers: { 'Authorization': 'Bearer ' + key }
        });
        const data = await res.json();
        
        if (res.ok) {
          if (rememberKey.value) {
            localStorage.setItem('saved_key', key);
          } else {
            localStorage.removeItem('saved_key');
          }
          
          localStorage.setItem('token', data.token);
          localStorage.setItem('user', JSON.stringify(data.user));
          points.value = data.user.points;
          balanceText.value = data.balance;
          isLoggedIn.value = true;
          loadHistory();
        } else {
          loginError.value = data.error || '密钥校验失败，请检查密钥是否正确';
        }
      } catch (err) {
        loginError.value = '网络错误: ' + err.message;
      } finally {
        isVerifying.value = false;
      }
    }

    // 刷新用户信息
    async function refreshUserProfile() {
      const token = localStorage.getItem('token');
      try {
        const res = await fetch('/api/user/profile', {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        if (res.ok) {
          const user = await res.json();
          points.value = user.points;
          balanceText.value = typeof user.points === 'number' ? `${user.points} 点` : user.points;
        }
      } catch (e) {
        console.warn('获取用户信息失败', e);
      }
    }

    // 登出
    function logout() {
      localStorage.removeItem('saved_key');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      isLoggedIn.value = false;
      loginKey.value = '';
    }

    // 跳转至发卡商店
    function goToShop() {
      window.open('/shop', '_blank');
    }

    // ── 加载各种静态资源 ──────────────────────────────────
    async function loadStaticData() {
      // 1. 加载画师 (将扁平的字符串数组映射为对象并固定分类)
      try {
        const res = await fetch('/data/json/artists-list.json');
        if (res.ok) {
          const rawList = await res.json();
          const categories = ['日系动漫', '写实唯美', '国风插画', '奇幻插画', '色调光影'];
          artists.value = rawList.map(name => {
            let hash = 0;
            for (let i = 0; i < name.length; i++) {
              hash = name.charCodeAt(i) + ((hash << 5) - hash);
            }
            const catIdx = Math.abs(hash) % categories.length;
            return {
              name: name,
              nameCn: name.replace(/_/g, ' '),
              category: categories[catIdx]
            };
          });
        }
      } catch(e) {
        console.error('加载画师列表失败', e);
      }

      // 2. 加载画风预设 (加时间戳防止缓存导致缩略图不更新)
      try {
        const res = await fetch(`/data/json/artistPresets.json?v=${new Date().getTime()}`);
        if (res.ok) {
          stylePresets.value = await res.json();
        }
      } catch(e) {}

      // 3. 加载负面预设
      try {
        const res = await fetch(`/data/json/negativePresets.json?v=${new Date().getTime()}`);
        if (res.ok) {
          negativePresets.value = await res.json();
          if (negativePresets.value.length > 0) {
            selectedNegativePreset.value = negativePresets.value[0].content;
          }
        }
      } catch(e) {}

      // 4. 异步加载游戏角色字典
      const games = ['原神', '星穹铁道', '碧蓝档案', '碧蓝航线', '明日方舟', '崩坏3'];
      for (const game of games) {
        try {
          const res = await fetch(`/data/character-prompts/${game}/json/${game}.json`);
          if (res.ok) {
            const data = await res.json();
            
            // 提取人物
            if (data.characters) {
              data.characters.forEach(c => {
                characters.value.push({
                  name: c.chinese,
                  englishName: c.english,
                  game: game,
                  tags: c.english + ', ' + (data.game?.english || ''),
                  image: `/data/character-prompts/${game}/images/${c.chinese}.png`
                });
              });
            }
            
            // 提取特殊组织（如愚人众）
            Object.keys(data).forEach(key => {
              if (key !== 'game' && key !== 'characters' && data[key].members) {
                data[key].members.forEach(m => {
                  characters.value.push({
                    name: m.chinese,
                    englishName: m.english,
                    game: game,
                    tags: m.english + ', ' + (data.game?.english || ''),
                    image: `/data/character-prompts/${game}/images/${m.chinese}.png`
                  });
                });
              }
            });
          }
        } catch (e) {
          console.warn(`加载${game}角色字典失败`, e);
        }
      }
    }

    // ── 生图接口交互 ──────────────────────────────────────
    
    // 设置预设尺寸
    function setResolution(w, h) {
      drawParams.width = w;
      drawParams.height = h;
      sizePreset.value = w + 'x' + h;
    }

    function onSizePresetChange() {
      if (customSize.value) return;
      const [w, h] = sizePreset.value.split('x').map(Number);
      setResolution(w, h);
    }

    // 清理参考图
    function clearReferenceImage(field) {
      drawParams[field] = null;
    }

    // 触发文件上传
    function triggerUpload(id) {
      document.getElementById(id).click();
    }

    // 处理参考图上传，转换为 Base64 格式
    function handleImageUpload(event, field) {
      const file = event.target.files[0];
      if (!file) return;
      
      const reader = new FileReader();
      reader.onload = (e) => {
        drawParams[field] = e.target.result;
      };
      reader.readAsDataURL(file);
    }

    // 融合画师提示词
    function addArtistPrompt(artist) {
      const sign = artist.name.includes(':') ? artist.name : `artist:${artist.name}`;
      if (drawParams.prompt.includes(sign)) return;
      
      if (drawParams.prompt.trim() === '') {
        drawParams.prompt = sign;
      } else {
        drawParams.prompt = drawParams.prompt.trim().replace(/,$/, '') + ', ' + sign;
      }
      currentTab.value = 'draw';
      
      // 平滑滚动回顶部
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // 融合角色提示词
    function addCharacterPrompt(char) {
      if (drawParams.prompt.includes(char.englishName)) return;
      
      if (drawParams.prompt.trim() === '') {
        drawParams.prompt = char.tags;
      } else {
        drawParams.prompt = drawParams.prompt.trim().replace(/,$/, '') + ', ' + char.tags;
      }
      currentTab.value = 'draw';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // 应用画风预设
    function applyStylePreset(preset) {
      if (preset.model) {
        drawParams.model = preset.model;
      }
      
      if (drawParams.prompt.trim() === '') {
        drawParams.prompt = preset.content;
      } else {
        drawParams.prompt = drawParams.prompt.trim().replace(/,$/, '') + ', ' + preset.content;
      }
      currentTab.value = 'draw';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function applyStylePresetFromModal(preset) {
      if (preset.model) {
        drawParams.model = preset.model;
      }
      
      // 直接覆盖画师框，不叠加
      drawParams.artist = preset.content;
      uiState.showStyleModal = false;
    }

    function randomStylePresetToArtist() {
      if (stylePresets.value.length === 0) return;
      const preset = stylePresets.value[Math.floor(Math.random() * stylePresets.value.length)];
      
      if (preset.model) {
        drawParams.model = preset.model;
      }
      
      // 直接覆盖画师框，不叠加
      drawParams.artist = preset.content;
    }

    // 应用负面预设
    function applyNegativePreset() {
      if (selectedNegativePreset.value) {
        drawParams.negativePrompt = selectedNegativePreset.value;
        // 重置选中项，让下拉框始终显示“负面预设”标题
        selectedNegativePreset.value = "";
      }
    }

    // 翻译提示词 (利用免费翻译 API，若失败则提示)
    async function translatePrompt() {
      const text = drawParams.prompt.trim();
      if (!text) return;
      
      // 如果都是英文和常用符号，不需要翻译
      if (/^[a-zA-Z0-9\s,\(\)\[\]\{\}\:\_\-\.\,\*\<\>]*$/.test(text)) {
        alert('您的提示词似乎已经是英文，无需翻译！');
        return;
      }
      
      translating.value = true;
      try {
        const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=zh|en`);
        const data = await res.json();
        if (res.ok && data.responseData && data.responseData.translatedText) {
          let trans = data.responseData.translatedText;
          // 清理翻译可能带出的多余标点
          trans = trans.replace(/，/g, ',').replace(/。/g, '');
          drawParams.prompt = trans;
        } else {
          alert('翻译失败，请手动输入英文提示词。');
        }
      } catch (e) {
        alert('翻译接口连接超时，请连接互联网或尝试直接使用英文。');
      } finally {
        translating.value = false;
      }
    }

    // ── 随机提示词 ──────────────────────────────────────
    const randomPromptPool = [
      '1girl, solo, looking at viewer, smile',
      '1boy, solo, looking at viewer, smile',
      'scenery, no humans, beautiful landscape',
      '1girl, solo, looking at viewer, smile, outdoor, cherry blossoms',
      '1girl, solo, cyberpunk, neon lights, night city',
      '1girl, solo, fantasy, magic, floating, detailed dress',
      '1girl, solo, school uniform, classroom, afternoon light',
      '1girl, solo, beach, summer, ocean, blue sky',
      '1girl, solo, gothic, dark atmosphere, moon light',
      '1girl, solo, winter, snow, warm clothes, scarf'
    ];
    
    function randomPrompt() {
      const idx = Math.floor(Math.random() * randomPromptPool.length);
      const qualityTags = 'best quality, masterpiece, very aesthetic, absurdres';
      drawParams.prompt = qualityTags + ', ' + randomPromptPool[idx];
    }

    // ── 配置导出/导入 ──────────────────────────────────
    function exportConfig() {
      const config = {
        version: 1,
        timestamp: new Date().toISOString(),
        drawParams: {
          prompt: drawParams.prompt,
          artist: drawParams.artist,
          negativePrompt: drawParams.negativePrompt,
          model: drawParams.model,
          width: drawParams.width,
          height: drawParams.height,
          steps: drawParams.steps,
          scale: drawParams.scale,
          cfg_rescale: drawParams.cfg_rescale,
          sampler: drawParams.sampler,
          noiseSchedule: drawParams.noiseSchedule,
          seed: drawParams.seed,
          smea: drawParams.smea,
          varietyPlus: drawParams.varietyPlus,
          vibeRefs: drawParams.vibeRefs.map(v => ({ image: v.image, strength: v.strength, extraction: v.extraction, enabled: v.enabled })),
          vibeStandardize: drawParams.vibeStandardize,
          characterRefs: drawParams.characterRefs.map(c => ({ prompt: c.prompt, negativePrompt: c.negativePrompt, x: c.x, y: c.y })),
          preciseStrength: drawParams.preciseStrength,
          preciseFidelity: drawParams.preciseFidelity,
          preciseType: drawParams.preciseType,
          img2imgStrength: drawParams.img2imgStrength,
          img2imgNoise: drawParams.img2imgNoise
        }
      };
      
      const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nini_config_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('配置已导出！');
    }
    
    function importConfig(event) {
      const file = event.target.files[0];
      if (!file) return;
      
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const config = JSON.parse(e.target.result);
          if (config.drawParams) {
            Object.keys(config.drawParams).forEach(key => {
              if (drawParams.hasOwnProperty(key)) {
                drawParams[key] = config.drawParams[key];
              }
            });
            showToast('配置导入成功！');
          } else {
            showToast('无效的配置文件格式');
          }
        } catch (err) {
          showToast('配置文件解析失败');
        }
      };
      reader.readAsText(file);
      event.target.value = '';
    }

    // ── Toast 提示 ─────────────────────────────────────
    function showToast(message) {
      const toast = document.createElement('div');
      toast.className = 'toast-notify';
      toast.textContent = message;
      document.body.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s ease';
        setTimeout(() => toast.remove(), 300);
      }, 2000);
    }

    // ── 提示词语法高亮渲染 ─────────────────────────────
    function renderPromptHighlight(text) {
      if (!text) return '';
      // Highlight {weight syntax}
      return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\{([^}]*)\}/g, '<span class="hl-bracket">{</span><span class="hl-weight">$1</span><span class="hl-bracket">}</span>')
        .replace(/\n/g, '<br>');
    }
    
    // ── 整理提示词 ─────────────────────────────────────
    function organizePrompt() {
      let text = drawParams.prompt.trim();
      if (!text) return;
      // 按逗号分割，去重，合并
      const parts = text.split(',').map(s => s.trim()).filter(Boolean);
      const unique = [...new Set(parts)];
      drawParams.prompt = unique.join(', ');
      showToast('提示词已整理去重！');
    }
    // ── 生成入口（支持批量/连续/单图）─────────────
    async function generateImage() {
      if (generating.value || !drawParams.prompt) return;

      // 自动保存：趁这次点击的手势续期文件夹权限（已授权则静默通过）
      renewAutoSavePermission();
      
      // 连续生成模式
      if (autoGenMode.value) {
        if (autoGenRunning.value) {
          autoGenStopFlag = true;
          autoGenRunning.value = false;
          return;
        }
        autoGenRunning.value = true;
        autoGenStopFlag = false;
        genCounter.value = 0;
        while (!autoGenStopFlag) {
          genCounter.value++;
          await doSingleGenerate();
          if (autoGenStopFlag) break;
          await new Promise(r => setTimeout(r, 1000));
        }
        autoGenRunning.value = false;
        return;
      }
      
      // 批量生成
      if (batchMode.value) {
        const count = Math.min(Math.max(batchCount.value || 1, 1), 10);
        genCounter.value = 0;
        for (let i = 0; i < count; i++) {
          if (autoGenStopFlag) break;
          genCounter.value++;
          await doSingleGenerate();
          if (i < count - 1) {
            await new Promise(r => setTimeout(r, 500));
          }
        }
        return;
      }
      
      // 单图生成
      genCounter.value = 1;
      await doSingleGenerate();
    }
    
    async function doSingleGenerate() {
      generating.value = true;
      currentImage.value = null;
      
      let tipIndex = 0;
      loadingTip.value = loadingTips[0];
      const tipInterval = setInterval(() => {
        tipIndex = (tipIndex + 1) % loadingTips.length;
        loadingTip.value = loadingTips[tipIndex];
      }, 5000);
      
      const token = localStorage.getItem('token');
      
      let finalSeed = null;
      if (drawParams.seed === -1 || drawParams.seed === "-1") {
        finalSeed = null;
      } else if (drawParams.seed !== null && drawParams.seed !== undefined && drawParams.seed !== '') {
        finalSeed = parseInt(drawParams.seed);
      } else {
        finalSeed = Math.floor(Math.random() * 4294967295);
      }

      const rawPrompt = drawParams.prompt.trim();
      const rawArtist = drawParams.artist.trim();
      let combinedInput = rawPrompt;
      if (rawArtist) {
        combinedInput = rawArtist + (rawPrompt ? ", " + rawPrompt : "");
      }
      
      if (autoQualityTags.value) {
        const qualityStr = 'best quality, masterpiece, very aesthetic, absurdres';
        combinedInput = qualityStr + (combinedInput ? ", " + combinedInput : "");
      }
      
      const payload = {
        action: drawParams.img2imgImage ? 'img2img' : 'generate',
        model: drawParams.model,
        input: combinedInput,
        prompt: rawPrompt,
        artist_string: rawArtist,
        parameters: {
          width: Number(drawParams.width),
          height: Number(drawParams.height),
          scale: Number(drawParams.scale),
          sampler: drawParams.sampler,
          steps: Number(drawParams.steps),
          n_samples: 1,
          ucPreset: 2,
          qualityToggle: false,
          autoSmea: false,
          dynamic_thresholding: false,
          controlnet_strength: 1,
          legacy: false,
          add_original_image: false,
          cfg_rescale: Number(drawParams.cfg_rescale),
          noise_schedule: drawParams.noiseSchedule,
          legacy_v3_extend: false,
          skip_cfg_above_sigma: drawParams.varietyPlus ? 19 : null,
          sm: drawParams.smea || false,
          sm_dyn: drawParams.smeaDyn || false,
          v4_prompt: {
            caption: {
              base_caption: combinedInput,
              char_captions: []
            },
            use_coords: false,
            use_order: true
          },
          v4_negative_prompt: {
            caption: {
              base_caption: drawParams.negativePrompt,
              char_captions: []
            },
            legacy_uc: false
          },
          legacy_uc: false,
          negative_prompt: drawParams.negativePrompt,
          reference_image_multiple: [],
          reference_information_extracted_multiple: [],
          reference_strength_multiple: [],
          deliberate_euler_ancestral_bug: false,
          prefer_brownian: true
        }
      };

      if (finalSeed !== null && finalSeed !== undefined) {
        payload.parameters.seed = finalSeed;
      }

      // V5 模型下官方暂未开通 氛围转移/角色参考：不组装对应参数，防止官方报错
      const v5SkippedFeatures = [];
      if (isV5.value) {
        if (drawParams.vibeRefs && drawParams.vibeRefs.some(v => v.image && v.enabled)) {
          v5SkippedFeatures.push('氛围转移');
        }
        if (drawParams.preciseImage) {
          v5SkippedFeatures.push('角色参考');
        }
      }

      if (!isV5.value && drawParams.vibeRefs && drawParams.vibeRefs.length > 0) {
        const validVibes = drawParams.vibeRefs.filter(v => v.image && v.enabled);
        if (validVibes.length > 0) {
          // 已提取/已导入 tensor 的参考图 → 走 cached（命中 +1 点，免编码）
          const withTensor = validVibes.filter(v => v.tensor);
          // 未提取的参考图 → 原图三数组，后端出图时编码（未命中 +5 点/张）
          const withoutTensor = validVibes.filter(v => !v.tensor);
          if (withTensor.length > 0) {
            payload.parameters.reference_image_multiple_cached = withTensor.map(v => ({
              cache_secret_key: 'vb_' + Math.random().toString(36).slice(2, 10),
              data: v.tensor
            }));
          }
          if (withoutTensor.length > 0) {
            payload.parameters.reference_image_multiple = withoutTensor.map(v => v.image.split(',')[1] || v.image);
            payload.parameters.reference_strength_multiple = withoutTensor.map(v => Number(v.strength));
            payload.parameters.reference_information_extracted_multiple = withoutTensor.map(v => Number(v.extraction));
          }
        }
      }
      
      if (drawParams.characterRefs && drawParams.characterRefs.length > 0) {
        const validChars = drawParams.characterRefs.filter(c => (c.prompt && c.prompt.trim() !== '') || (c.negativePrompt && c.negativePrompt.trim() !== ''));
        if (validChars.length > 0) {
          payload.parameters.v4_prompt.caption.char_captions = validChars.map(c => ({
            char_caption: c.prompt ? c.prompt.trim() : "",
            centers: [{"x": c.x !== undefined ? Number(c.x) : 0.5, "y": c.y !== undefined ? Number(c.y) : 0.5}]
          }));
          payload.parameters.v4_negative_prompt.caption.char_captions = validChars.map(c => ({
            char_caption: c.negativePrompt ? c.negativePrompt.trim() : "",
            centers: [{"x": c.x !== undefined ? Number(c.x) : 0.5, "y": c.y !== undefined ? Number(c.y) : 0.5}]
          }));
        }
      }

      if (!isV5.value && drawParams.preciseImage) {
        const typeMapping = {
          "角色 & Style": "character&style",
          "角色": "character",
          "Style": "style"
        };
        const preciseBase64 = drawParams.preciseImage.split(',')[1] || drawParams.preciseImage;
        payload.parameters.director_reference_images = [preciseBase64];
        payload.parameters.director_reference_strength_values = [Number(drawParams.preciseStrength)];
        payload.parameters.director_reference_secondary_strength_values = [1 - Number(drawParams.preciseFidelity)];
        payload.parameters.director_reference_information_extracted = [1];
        payload.parameters.director_reference_descriptions = [{
          caption: {
            base_caption: typeMapping[drawParams.preciseType] || "character&style",
            char_captions: []
          },
          legacy_uc: false
        }];
      }
      if (v5SkippedFeatures.length > 0) {
        showToast(`当前为 Nai 5 模型，${v5SkippedFeatures.join('、')}官方暂未开通，本次已自动忽略该设置`);
      }

      if (drawParams.img2imgImage) {
        const img2imgBase64 = drawParams.img2imgImage.split(',')[1] || drawParams.img2imgImage;
        payload.parameters.strength = Number(drawParams.img2imgStrength);
        payload.parameters.noise = Number(drawParams.img2imgNoise);
        if (finalSeed !== null && finalSeed !== undefined) {
          payload.parameters.extra_noise_seed = finalSeed - 1;
        }
        payload.parameters.image = img2imgBase64;
        payload.parameters.img2img = {
          color_correct: true,
          strength: Number(drawParams.img2imgStrength)
        };
      }

      try {
        const res = await fetch('/api/novelai/generate', {
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ' + token,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });
        
        const data = await res.json();
        
        if (res.ok && data.success && data.images && data.images.length > 0) {
          currentImage.value = data.images[0];
          
          resultParams.value = {
            prompt: rawPrompt,
            artist: rawArtist,
            negative_prompt: drawParams.negativePrompt,
            model: drawParams.model,
            width: drawParams.width,
            height: drawParams.height,
            steps: drawParams.steps,
            scale: drawParams.scale,
            cfg_rescale: drawParams.cfg_rescale,
            sampler: drawParams.sampler,
            seed: data.seed || finalSeed,
            sm: drawParams.smea,
            sm_dyn: drawParams.smeaDyn,
            skip_cfg_above_sigma: drawParams.varietyPlus ? 19 : null
          };
          
          // 保存到本地 IndexedDB (需要深拷贝以去除 Vue 的 Proxy 响应式封装，否则会报 clone error)
          const record = {
            id: 'gen_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            timestamp: new Date().toISOString(),
            prompt: resultParams.value.prompt,
            model: resultParams.value.model,
            parameters: JSON.parse(JSON.stringify(resultParams.value)),
            image: currentImage.value
          };
          await saveToDB(record);
          autoSaveImage(record.image, { prompt: record.prompt, seed: resultParams.value.seed });
          autoDownloadImage(record.image, { prompt: record.prompt, seed: resultParams.value.seed });

          refreshUserProfile();
          loadHistory();
        } else {
          showToast('生成失败: ' + (data.error || '未知错误'));
        }
      } catch (err) {
        showToast('生图网络请求异常: ' + err.message);
      } finally {
        clearInterval(tipInterval);
        generating.value = false;
      }
    }

    // 下载生成的图片
    function downloadImage() {
      if (!currentImage.value) return;
      const link = document.createElement('a');
      link.href = currentImage.value;
      link.download = `nini_${Date.now()}.png`;
      link.click();
    }

    function downloadBananaImage() {
      if (!bananaImage.value) return;
      const link = document.createElement('a');
      link.href = bananaImage.value;
      link.download = `banana_${Date.now()}.png`;
      link.click();
    }

    // 复制参数到剪贴板
    function copyParameters() {
      if (!resultParams.value.prompt) return;
      
      const text = `Prompt: ${resultParams.value.prompt}\nNegative Prompt: ${resultParams.value.negative_prompt}\nModel: ${resultParams.value.model}\nSize: ${resultParams.value.width}x${resultParams.value.height}\nSteps: ${resultParams.value.steps}\nScale: ${resultParams.value.scale}\nCFG Rescale: ${resultParams.value.cfg_rescale || 0.0}\nSampler: ${resultParams.value.sampler}\nSeed: ${resultParams.value.seed}`;
      
      navigator.clipboard.writeText(text)
        .then(() => alert('已成功复制生图参数到剪贴板！'))
        .catch(() => alert('复制失败，请手动记录'));
    }

    // ═══════════════════════════════════════════════════════════════
    //  图片「拖入 / 粘贴」→「你想对这张图片做什么」选择窗
    //  对齐 NovelAI 官网交互：图生图 / 氛围转移 / 角色参考 + 分字段导入元数据
    //  ⚠️ V5 官方尚未开放氛围转移与角色参考（只有图生图可用），此处同样封锁
    // ═══════════════════════════════════════════════════════════════
    const imageIntent = reactive({
      visible: false,
      dataUrl: '',
      fileName: '',
      fileSize: 0,
      meta: null,            // /api/nai-metadata 的返回体 {code, message, data}
      parsing: false,
      parseError: '',
      dropActive: false,
      checked: { prompt: true, uc: true, characters: true, append: false, settings: true, seed: true },
      cleanImports: false
    });

    // 质量 / 美学「增益词」清单（Clean Imports 勾选时从导入的正向提示词里剔除）
    const BOOST_TAGS = [
      'best quality', 'amazing quality', 'great quality', 'normal quality',
      'bad quality', 'worst quality', 'masterpiece', 'top aesthetic',
      'very aesthetic', 'aesthetic', 'displeasing', 'very displeasing',
      'absurdres', 'highres'
    ];

    function isImageFile(file) {
      if (!file) return false;
      if (file.type && file.type.indexOf('image/') === 0) return true;
      return /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name || '');
    }

    // 剔除提示词里的增益词（逐个 tag 比对，保留 {}/[] 以外的原样）
    function stripBoostTags(text) {
      if (!text) return '';
      const kept = String(text).split(',').filter(function (seg) {
        const bare = seg.trim().replace(/^[{[]+/, '').replace(/[}\]]+$/, '').trim().toLowerCase();
        return bare !== '' && BOOST_TAGS.indexOf(bare) === -1;
      });
      return kept.map(function (s) { return s.trim(); }).filter(Boolean).join(', ');
    }

    function closeImageIntent() {
      imageIntent.visible = false;
      imageIntent.dropActive = false;
    }

    // 打开选择窗：读预览 + 请求后端解析元数据（并发，谁先回来都能用）
    function openImageIntent(file) {
      if (!isImageFile(file)) { showToast('只支持图片文件（PNG / JPG / WebP）'); return; }
      imageIntent.visible = true;
      imageIntent.dataUrl = '';
      imageIntent.fileName = file.name || '粘贴的图片.png';
      imageIntent.fileSize = file.size || 0;
      imageIntent.meta = null;
      imageIntent.parseError = '';
      imageIntent.parsing = true;
      imageIntent.cleanImports = false;
      imageIntent.checked = { prompt: true, uc: true, characters: true, append: false, settings: true, seed: true };

      const reader = new FileReader();
      reader.onload = function (e) { imageIntent.dataUrl = e.target.result; };
      reader.readAsDataURL(file);

      parseImageIntentMetadata(file);
    }

    async function parseImageIntentMetadata(file) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await fetch('/api/nai-metadata', { method: 'POST', body: formData });
        const data = await res.json();
        if (data && data.code === 0) {
          imageIntent.meta = data;
        } else {
          imageIntent.meta = null;
          imageIntent.parseError = (data && data.message) || '未检出可用的 NovelAI 元数据';
        }
      } catch (e) {
        imageIntent.meta = null;
        imageIntent.parseError = '解析请求异常：' + ((e && e.message) ? e.message : e);
      } finally {
        imageIntent.parsing = false;
      }
    }

    // ── 拖入：提示词框 / 提示词面板 ──────────────────────────
    function onImageDragOver(e) {
      const dt = e.dataTransfer;
      if (!dt) return;
      const types = dt.types || [];
      let hasFile = false;
      for (let i = 0; i < types.length; i++) {
        if (types[i] === 'Files') { hasFile = true; break; }
      }
      if (!hasFile) return;
      imageIntent.dropActive = true;
    }

    function onImageDragLeave() {
      imageIntent.dropActive = false;
    }

    function onImageDrop(e) {
      imageIntent.dropActive = false;
      const dt = e.dataTransfer;
      if (!dt || !dt.files || !dt.files.length) return;
      let file = null;
      for (let i = 0; i < dt.files.length; i++) {
        if (isImageFile(dt.files[i])) { file = dt.files[i]; break; }
      }
      if (!file) { showToast('只支持拖入图片文件（PNG / JPG / WebP）'); return; }
      openImageIntent(file);
    }

    // ── 粘贴：Ctrl+V 把剪贴板里的图片直接送进选择窗 ───────────
    function onImageIntentPaste(e) {
      if (imageIntent.visible) return;
      const dt = e.clipboardData;
      if (!dt) return;
      let file = null;
      const items = dt.items || [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file' && /^image\//i.test(items[i].type || '')) {
          file = items[i].getAsFile();
          if (file) break;
        }
      }
      if (!file && dt.files && dt.files.length) {
        for (let i = 0; i < dt.files.length; i++) {
          if (isImageFile(dt.files[i])) { file = dt.files[i]; break; }
        }
      }
      if (!file) return;
      e.preventDefault();
      openImageIntent(file);
    }

    // ── 兜底：拖到页面任意位置都不让浏览器直接打开图片文件 ────────
    // 拖到提示词框由模板上的 @drop.prevent 处理（defaultPrevented 已置位，这里跳过）
    function onGlobalDragOver(e) {
      if (e.defaultPrevented) return;
      const dt = e.dataTransfer;
      if (!dt) return;
      const types = dt.types || [];
      let hasFile = false;
      for (let i = 0; i < types.length; i++) {
        if (types[i] === 'Files') { hasFile = true; break; }
      }
      if (!hasFile) return;
      e.preventDefault();                  // 关键：阻止浏览器把拖入的图片当文件打开
      if (!imageIntent.visible) imageIntent.dropActive = true;
    }

    function onGlobalDrop(e) {
      imageIntent.dropActive = false;
      if (e.defaultPrevented) return;      // 提示词框 / 元数据页签已经处理过了
      const dt = e.dataTransfer;
      if (!dt || !dt.files || !dt.files.length) return;
      e.preventDefault();
      let file = null;
      for (let i = 0; i < dt.files.length; i++) {
        if (isImageFile(dt.files[i])) { file = dt.files[i]; break; }
      }
      if (!file) return;
      openImageIntent(file);
    }

    function onGlobalDragLeave(e) {
      if (e.relatedTarget) return;         // 还在窗口内，忽略
      imageIntent.dropActive = false;
    }

    function goDrawTab() {
      currentTab.value = 'draw';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // 异步查这张图是否已在服务端 Vibe 缓存里（命中则出图按 +1 点）
    async function checkVibeCacheFor(index, dataUrl) {
      try {
        const res = await fetch('/api/check_vibe_cache', {
          method: 'POST',
          body: JSON.stringify({ image: dataUrl }),
          headers: { 'Content-Type': 'application/json' }
        });
        const data = await res.json();
        if (data && data.hit && drawParams.vibeRefs[index]) {
          drawParams.vibeRefs[index].cacheHit = true;
        }
      } catch (e) {
        // 查缓存失败不影响主流程
      }
    }

    // ── 三个分流按钮 ─────────────────────────────────────────
    function pickImageIntent(kind) {
      if (!imageIntent.dataUrl) { showToast('图片还在读取，请稍候…'); return; }
      const dataUrl = imageIntent.dataUrl;

      if (kind === 'img2img') {
        drawParams.img2imgImage = dataUrl;
        uiState.img2imgExpanded = true;
        closeImageIntent();
        goDrawTab();
        showToast('已设为图生图底图，可继续微调重绘幅度 (Strength)');
        return;
      }

      if (kind === 'vibe') {
        if (isV5.value) {
          showToast('当前为 Nai 5 模型，官方尚未开放氛围转移，请先切换到 Nai 4.5 及以下');
          return;
        }
        if (drawParams.vibeRefs.length >= 6) {
          showToast('氛围参考图最多 6 张，请先删除一张再添加');
          return;
        }
        drawParams.vibeRefs.push({
          image: dataUrl, tensor: null, strength: 0.6, extraction: 1.0,
          enabled: true, extracted: false, extracting: false, cacheHit: false
        });
        const idx = drawParams.vibeRefs.length - 1;
        uiState.vibeExpanded = true;
        checkVibeCacheFor(idx, dataUrl);
        closeImageIntent();
        goDrawTab();
        showToast('已添加为氛围参考图（第 ' + (idx + 1) + ' 张）');
        return;
      }

      if (kind === 'precise') {
        if (isV5.value) {
          showToast('当前为 Nai 5 模型，官方尚未开放角色参考，请先切换到 Nai 4.5 及以下');
          return;
        }
        drawParams.preciseImage = dataUrl;
        uiState.preciseExpanded = true;
        closeImageIntent();
        goDrawTab();
        showToast('已设为角色参考 (Director Reference) 图片');
        return;
      }
    }

    // ── 分字段导入元数据 ─────────────────────────────────────
    function applyImageIntentMetadata() {
      const meta = (imageIntent.meta && imageIntent.meta.code === 0) ? imageIntent.meta.data : null;
      if (!meta) { showToast('这张图片没有可导入的 NovelAI 元数据'); return; }

      const c = imageIntent.checked;
      const applied = [];

      if (c.prompt) {
        // 「Clean Imports」＝剔除导入提示词里的质量/美学增益词（官网同名字段），
        // 避免与站内「质量预设」自动注入的增益词叠加。
        let p = meta.prompt || '';
        if (imageIntent.cleanImports) p = stripBoostTags(p);
        drawParams.prompt = p;
        applied.push('正向提示词');
      }

      if (c.uc) {
        drawParams.negativePrompt = meta.negative_prompt || '';
        applied.push('负面提示词');
      }

      if (c.characters) {
        const chars = Array.isArray(meta.characters) ? meta.characters : [];
        if (chars.length > 0) {
          const mapped = chars.map(function (ch) {
            return {
              prompt: ch.prompt || '',
              negativePrompt: ch.negative_prompt || '',
              x: (typeof ch.x === 'number') ? ch.x : 0.5,
              y: (typeof ch.y === 'number') ? ch.y : 0.5
            };
          });
          drawParams.characterRefs = c.append
            ? (drawParams.characterRefs || []).concat(mapped)
            : mapped;
          uiState.charExpanded = true;
          applied.push('角色 ×' + mapped.length);
        }
      }

      if (c.settings) {
        const s = meta.settings || {};
        if (s.model) drawParams.model = s.model;
        if (s.width && s.height) setResolution(Number(s.width), Number(s.height));
        if (s.steps) drawParams.steps = Number(s.steps);
        if (typeof s.scale === 'number' && s.scale > 0) drawParams.scale = s.scale;
        if (typeof s.cfg_rescale === 'number') drawParams.cfg_rescale = s.cfg_rescale;
        if (s.sampler) drawParams.sampler = s.sampler;
        if (s.noise_schedule) drawParams.noiseSchedule = s.noise_schedule;
        drawParams.smea = !!s.sm;
        drawParams.smeaDyn = !!s.sm_dyn;
        drawParams.varietyPlus = !!s.variety_plus;
        applied.push('生成设置');
      }

      if (c.seed && meta.seed !== null && meta.seed !== undefined && meta.seed !== '') {
        drawParams.seed = Number(meta.seed);
        applied.push('随机种子');
      }

      closeImageIntent();
      goDrawTab();
      showToast(applied.length ? ('已导入：' + applied.join('、')) : '没有勾选任何可导入的字段');
    }

    // ── 图像元数据解析逻辑 ─────────────────────────────────
    
    // 处理拖拽文件解析
    function handleMetadataDrop(e) {
      uiState.dragOver = false;
      imageIntent.dropActive = false;
      const file = e.dataTransfer.files[0];
      if (file) parseFileMetadata(file);
    }

    // 处理文件选择解析
    function handleMetadataUpload(e) {
      const file = e.target.files[0];
      if (file) parseFileMetadata(file);
    }

    // 上传并请求 server.py 解析元数据（解析成功会自动留一条本机记录）
    async function parseFileMetadata(file) {
      uiState.parsingMetadata = true;
      parsedMetadata.value = null;
      activeMetaRecordId.value = null;

      // 读成 dataURL：既当预览，也用来生成存进浏览器的小缩略图
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result || '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      metadataPreviewUrl.value = dataUrl;

      const formData = new FormData();
      formData.append('file', file);

      try {
        const res = await fetch('/api/nai-metadata', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        parsedMetadata.value = data;
        if (data && data.code === 0 && data.data) {
          const thumb = await makeThumbnail(dataUrl, META_THUMB_SIDE);
          await saveMetadataRecord(data.data, thumb, file.name, file.size);
        }
      } catch (e) {
        parsedMetadata.value = { code: -1, message: '解析发生网络异常: ' + e.message };
      } finally {
        uiState.parsingMetadata = false;
      }
    }

    // 导入解析出的元数据到主操作台
    function applyParsedMetadata() {
      if (!parsedMetadata.value || parsedMetadata.value.code !== 0) return;
      
      const info = parsedMetadata.value.data;
      reuseParams(info);
      currentTab.value = 'draw';
      showToast('已把原图的提示词与生成参数导入创作台');
    }

        // 一键套用参数
    // 同时兼容两种数据形状：历史记录里的「生成参数」平铺对象，
    // 以及元数据解析结果（设置类字段收在 settings{} 里，角色在 characters[]）。
    function reuseParams(params) {
      const s = params.settings || {};

      drawParams.prompt = params.prompt || '';
      drawParams.artist = params.artist || '';
      drawParams.negativePrompt = params.negative_prompt || '';
      drawParams.steps = params.steps || 23;
      drawParams.scale = params.scale || 5.0;

      drawParams.cfg_rescale = (params.cfg_rescale !== undefined && params.cfg_rescale !== null)
        ? params.cfg_rescale
        : (s.cfg_rescale || 0.0);

      const sampler = params.sampler || s.sampler;
      if (sampler) drawParams.sampler = sampler;

      const noise = params.noise_schedule || s.noise_schedule;
      if (noise) drawParams.noiseSchedule = noise;

      // 用 setResolution 而不是直接赋值，保证「图片尺寸」下拉能同步显示
      const rw = params.width || s.width;
      const rh = params.height || s.height;
      if (rw && rh) setResolution(Number(rw), Number(rh));

      if (params.seed !== null && params.seed !== undefined && params.seed !== '') {
        drawParams.seed = params.seed;
      }

      const model = params.model || s.model;
      if (model) drawParams.model = model;

      // 智能增强参数与 Variety+
      drawParams.smea = (params.sm !== undefined) ? !!params.sm : !!s.sm;
      drawParams.smeaDyn = (params.sm_dyn !== undefined) ? !!params.sm_dyn : !!s.sm_dyn;
      drawParams.varietyPlus = (params.skip_cfg_above_sigma === 19) || !!s.variety_plus;

      // 多角色参考：元数据里带了就一并还原（历史记录没有这个字段，走不到这里）
      if (Array.isArray(params.characters) && params.characters.length > 0) {
        drawParams.characterRefs = params.characters.map(function (ch) {
          return {
            prompt: ch.prompt || '',
            negativePrompt: ch.negative_prompt || '',
            x: (typeof ch.x === 'number') ? ch.x : 0.5,
            y: (typeof ch.y === 'number') ? ch.y : 0.5
          };
        });
        uiState.charExpanded = true;
      }
    }

    // ═══════════════════════════════════════════════════════════
    //  元数据解析页 · 客户本机解析记录
    //  只写进客户自己浏览器的 IndexedDB，服务器不留存、不上传
    // ═══════════════════════════════════════════════════════════
    const META_STORE = 'metadataRecords';
    const META_MAX = 60;             // 最多保留 60 条，超出自动丢最旧的
    const META_THUMB_SIDE = 180;     // 缩略图最长边（原图几 MB，不能整张塞进浏览器库）
    const metadataRecords = ref([]);
    const activeMetaRecordId = ref(null);

    // 当前解析结果里的「角色」与「设置」分组（模板直接用，避免模板里写复杂表达式）
    const parsedCharacters = computed(() => {
      const m = parsedMetadata.value;
      return (m && m.data && Array.isArray(m.data.characters)) ? m.data.characters : [];
    });

    const parsedSettings = computed(() => {
      const m = parsedMetadata.value;
      const s = (m && m.data && m.data.settings) || {};
      const dash = (v) => (v === undefined || v === null || v === '') ? '—' : v;
      return {
        cfg_rescale: dash(s.cfg_rescale),
        sm: !!s.sm,
        sm_dyn: !!s.sm_dyn,
        variety_plus: !!s.variety_plus
      };
    });

    // 生成小缩略图（原图动辄几 MB，直接存 dataURL 会把浏览器库撑爆）
    function makeThumbnail(dataUrl, maxSide) {
      return new Promise((resolve) => {
        if (!dataUrl) { resolve(''); return; }
        const img = new Image();
        img.onload = () => {
          try {
            const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const cv = document.createElement('canvas');
            cv.width = w;
            cv.height = h;
            cv.getContext('2d').drawImage(img, 0, 0, w, h);
            resolve(cv.toDataURL('image/jpeg', 0.72));
          } catch (e) {
            resolve('');
          }
        };
        img.onerror = () => resolve('');
        img.src = dataUrl;
      });
    }

    async function loadMetadataRecords() {
      try {
        if (!db) await initDB();
        const rows = await new Promise((resolve, reject) => {
          const tx = db.transaction([META_STORE], 'readonly');
          const req = tx.objectStore(META_STORE).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = (e) => reject(e);
        });
        rows.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        metadataRecords.value = rows;
      } catch (e) {
        console.warn('读取本地解析记录失败', e);
      }
    }

    async function deleteMetadataRecordById(id) {
      if (!db) await initDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction([META_STORE], 'readwrite');
        tx.objectStore(META_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = (e) => reject(e);
      });
    }

    async function saveMetadataRecord(meta, thumbDataUrl, fileName, fileSize) {
      try {
        if (!db) await initDB();
        const record = {
          id: 'meta_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          timestamp: new Date().toISOString(),
          fileName: fileName || 'image.png',
          fileSize: fileSize || 0,
          thumb: thumbDataUrl || '',
          extractionMethod: meta.extraction_method || '',
          data: JSON.parse(JSON.stringify(meta))
        };
        await new Promise((resolve, reject) => {
          const tx = db.transaction([META_STORE], 'readwrite');
          tx.objectStore(META_STORE).add(record);
          tx.oncomplete = () => resolve();
          tx.onerror = (e) => reject(e);
        });
        activeMetaRecordId.value = record.id;
        await loadMetadataRecords();

        // 超出上限丢最旧的几条
        const surplus = metadataRecords.value.slice(META_MAX);
        for (let i = 0; i < surplus.length; i++) {
          await deleteMetadataRecordById(surplus[i].id);
        }
        if (surplus.length) await loadMetadataRecords();
      } catch (e) {
        console.warn('保存本地解析记录失败', e);
      }
    }

    // 点击记录 → 回看那一次解析出来的完整参数
    function viewMetadataRecord(rec) {
      if (!rec || !rec.data) return;
      activeMetaRecordId.value = rec.id;
      parsedMetadata.value = { code: 0, message: '提取成功', data: rec.data };
      metadataPreviewUrl.value = rec.thumb || '';
      uiState.parsingMetadata = false;
    }

    async function deleteMetadataRecord(rec) {
      if (!rec) return;
      if (!confirm('删除这条本地解析记录？\n\n只影响你本机浏览器，不影响已导入创作台的参数。')) return;
      try {
        await deleteMetadataRecordById(rec.id);
        if (activeMetaRecordId.value === rec.id) {
          activeMetaRecordId.value = null;
          parsedMetadata.value = null;
          metadataPreviewUrl.value = null;
        }
        await loadMetadataRecords();
        showToast('已删除该条解析记录');
      } catch (e) {
        showToast('删除失败：' + ((e && (e.message || e.name)) || '未知错误'));
      }
    }

    async function clearMetadataRecords() {
      const total = metadataRecords.value.length;
      if (!total) return;
      if (!confirm('清空本机全部 ' + total + ' 条解析记录？\n\n这些记录只存在你的浏览器里，清空后无法找回。')) return;
      try {
        if (!db) await initDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction([META_STORE], 'readwrite');
          tx.objectStore(META_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = (e) => reject(e);
        });
        metadataRecords.value = [];
        activeMetaRecordId.value = null;
        parsedMetadata.value = null;
        metadataPreviewUrl.value = null;
        showToast('已清空 ' + total + ' 条本地解析记录');
      } catch (e) {
        showToast('清空失败：' + ((e && (e.message || e.name)) || '未知错误'));
      }
    }

    function formatMetaTime(iso) {
      try {
        const d = new Date(iso);
        const p = (n) => (n < 10 ? '0' + n : '' + n);
        return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
      } catch (e) {
        return '';
      }
    }

    // ── 历史记录板块 ──────────────────────────────────────
    // === IndexedDB 本地历史存储引擎 ===
    const dbName = 'NiniDrawHistoryDB';
    const storeName = 'historyRecords';
    const dbVersion = 3;
    let db = null;

    function initDB() {
      return new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName, dbVersion);
        request.onupgradeneeded = (e) => {
          const database = e.target.result;
          if (!database.objectStoreNames.contains(storeName)) {
            database.createObjectStore(storeName, { keyPath: 'id' });
          }
          if (!database.objectStoreNames.contains('settings')) {
            database.createObjectStore('settings', { keyPath: 'key' });
          }
          // 元数据解析页的「本地解析记录」（只存在客户浏览器，服务器不留存）
          if (!database.objectStoreNames.contains('metadataRecords')) {
            database.createObjectStore('metadataRecords', { keyPath: 'id' });
          }
        };
        request.onsuccess = (e) => {
          db = e.target.result;
          resolve(db);
        };
        request.onerror = (e) => {
          console.error("IndexedDB 初始化失败", e);
          reject(e);
        };
      });
    }

    async function saveToDB(record) {
      if (!db) await initDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.add(record);
        request.onsuccess = () => resolve();
        request.onerror = (e) => reject(e);
      });
    }

    async function getAllFromDB() {
      if (!db) await initDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([storeName], 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.getAll();
        request.onsuccess = () => {
          const records = request.result || [];
          // 按时间倒序排序（最新的在前）
          records.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
          resolve(records);
        };
        request.onerror = (e) => reject(e);
      });
    }

    async function deleteFromDB(id) {
      if (!db) await initDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = (e) => reject(e);
      });
    }

    // 历史记录相关逻辑
    async function loadHistory() {
      try {
        historyRecords.value = await getAllFromDB();
      } catch (e) {
        console.warn('读取本地历史记录失败', e);
      }
    }

    // 下载单张历史图片
    function downloadHistoryFile(record) {
      const link = document.createElement('a');
      link.href = record.image.startsWith('data:') ? record.image : 'data:image/png;base64,' + record.image;
      link.download = record.id + '.png';
      link.click();
    }

    // 一键下载全部历史图片
    async function downloadAllHistoryFiles() {
      if (historyRecords.value.length === 0) return;
      
      showToast(`开始下载 ${historyRecords.value.length} 张图片，请不要关闭页面...`);
      
      for (let i = 0; i < historyRecords.value.length; i++) {
        const record = historyRecords.value[i];
        // 延时下载以防止被浏览器识别为恶意连击拦截
        await new Promise(resolve => setTimeout(resolve, 300));
        downloadHistoryFile(record);
      }
      showToast('所有图片下载指令已发送！');
    }

    // ══ 作品自动保存到本地文件夹（File System Access API，2026-09-10 新增）══
    // 说明：9876 服务端出图文件 60 秒即删、不保留历史，图片的唯一长期落点是客户自己的电脑。
    // 这里让客户授权一次文件夹，之后每次出图自动写入，无需手动下载。
    const SETTINGS_STORE = 'settings';
    const AUTO_SAVE_KEY = 'autoSaveDirHandle';
    const FSA_OPTS = { mode: 'readwrite' };

    // FSA 需要「安全上下文」：https 或 localhost。客户若用 http://IP:9876 直连则不可用，
    // 这时降级为「出图后自动下载到浏览器下载文件夹」（不依赖 https）。
    const isSecureCtx = typeof window !== 'undefined' && window.isSecureContext !== false;
    const hasFSA = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
    const autoSaveSupported = ref(hasFSA);
    const autoSaveBlockReason = computed(() => (hasFSA ? '' : (isSecureCtx ? 'browser' : 'insecure')));
    const autoDownloadEnabled = ref(typeof localStorage !== 'undefined' && localStorage.getItem('auto_download') === 'true');
    const autoSaveEnabled = ref(false);
    const autoSaveDirName = ref('');
    const autoSaveState = ref('off');        // off | granted | need-reauth | error
    const autoSaveErrorText = ref('');
    const exporting = ref(false);
    const exportProgress = ref(0);
    // ⚠️ handle 必须放在普通变量里：Vue 的 Proxy 包裹会让 handle 的方法调用抛 Illegal invocation
    let autoSaveDirHandle = null;

    const autoSaveStateText = computed(() => {
      if (!autoSaveSupported.value) {
        return autoSaveBlockReason.value === 'insecure' ? '需 https 访问' : '浏览器不支持';
      }
      if (!autoSaveEnabled.value) return '未开启';
      if (autoSaveState.value === 'granted') return '已开启 · 自动写入';
      if (autoSaveState.value === 'need-reauth') return '需重新确认文件夹';
      if (autoSaveState.value === 'error') return '写入失败';
      return '未开启';
    });

    function idbSetting(mode, key, value) {
      return new Promise((resolve) => {
        const run = () => {
          try {
            const tx = db.transaction([SETTINGS_STORE], mode);
            const store = tx.objectStore(SETTINGS_STORE);
            const req = mode === 'readonly' ? store.get(key) : store.put({ key: key, value: value });
            if (mode === 'readonly') {
              req.onsuccess = () => resolve(req.result ? req.result.value : null);
              req.onerror = () => resolve(null);
            } else {
              tx.oncomplete = () => resolve(true);
              tx.onerror = () => resolve(false);
            }
          } catch (e) {
            console.warn('设置读写失败', e);
            resolve(null);
          }
        };
        if (!db) { initDB().then(run).catch(() => resolve(null)); } else { run(); }
      });
    }

    function idbGetSetting(key) { return idbSetting('readonly', key, null); }
    function idbPutSetting(key, value) { return idbSetting('readwrite', key, value); }
    function idbDelSetting(key) { return idbSetting('readwrite', key, null); }

    async function fsaQuery(handle) {
      try { return await handle.queryPermission(FSA_OPTS); } catch (e) { return 'denied'; }
    }

    async function fsaEnsure(handle, allowPrompt) {
      if (!handle) return false;
      let s = await fsaQuery(handle);
      if (s === 'granted') return true;
      if (!allowPrompt) return false;
      try { s = await handle.requestPermission(FSA_OPTS); } catch (e) { s = 'denied'; }
      return s === 'granted';
    }

    function pad2(n) { return String(n).padStart(2, '0'); }

    function dataUrlToBlob(dataUrl) {
      if (!dataUrl) return new Blob([]);
      let b64 = dataUrl;
      let mime = 'image/png';
      if (dataUrl.startsWith('data:')) {
        const comma = dataUrl.indexOf(',');
        const head = dataUrl.slice(5, comma);
        mime = head.split(';')[0] || 'image/png';
        b64 = dataUrl.slice(comma + 1);
      }
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    }

    function autoSaveFileName(meta) {
      const d = new Date();
      const t = '' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
      const tag = String((meta && meta.prompt) || '').replace(/[\s\\/:*?"<>|]+/g, '').slice(0, 12) || '作品';
      const seed = (meta && meta.seed !== undefined && meta.seed !== null && meta.seed !== '') ? '_' + meta.seed : '';
      return t + '_' + tag + seed + '.png';
    }

    function dayFolderName(date) {
      const d = date || new Date();
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }

    async function writeBlobToDir(dirHandle, dayName, fileName, blob) {
      const dayDir = await dirHandle.getDirectoryHandle(dayName, { create: true });
      let name = fileName;
      for (let i = 1; i <= 5; i++) {
        try { await dayDir.getFileHandle(name); name = fileName.replace(/\.png$/i, '_' + i + '.png'); }
        catch (e) { break; }
      }
      const fh = await dayDir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(blob);
      await w.close();
      return dayName + '/' + name;
    }

    async function restoreAutoSave() {
      if (!autoSaveSupported.value) return;
      const h = await idbGetSetting(AUTO_SAVE_KEY);
      if (!h) return;
      autoSaveDirHandle = h;
      autoSaveDirName.value = h.name || '';
      autoSaveEnabled.value = true;
      const s = await fsaQuery(h);
      autoSaveState.value = (s === 'granted') ? 'granted' : 'need-reauth';
    }

    async function pickAutoSaveDir() {
      if (!autoSaveSupported.value) {
        showToast('当前浏览器不支持自动保存，请用电脑版 Chrome / Edge，或点「导出全部」打包下载');
        return;
      }
      try {
        const h = await window.showDirectoryPicker({ id: 'nini-auto-save', mode: 'readwrite', startIn: 'pictures' });
        autoSaveDirHandle = h;
        autoSaveDirName.value = h.name || '';
        autoSaveEnabled.value = true;
        autoSaveState.value = 'granted';
        autoSaveErrorText.value = '';
        await idbPutSetting(AUTO_SAVE_KEY, h);
        showToast('已开启自动保存，出图会自动写入「' + (h.name || '所选文件夹') + '」');
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        showToast('选择文件夹失败：' + ((e && (e.message || e.name)) || '未知错误'));
      }
    }

    async function toggleAutoSave() {
      if (autoSaveEnabled.value) {
        autoSaveEnabled.value = false;
        autoSaveDirHandle = null;
        autoSaveDirName.value = '';
        autoSaveState.value = 'off';
        autoSaveErrorText.value = '';
        await idbDelSetting(AUTO_SAVE_KEY);
        showToast('已关闭自动保存');
      } else {
        await pickAutoSaveDir();
      }
    }

    async function autoSaveImage(dataUrl, meta) {
      if (!autoSaveEnabled.value || !autoSaveDirHandle || !dataUrl) return;
      try {
        const ok = await fsaEnsure(autoSaveDirHandle, false);
        if (!ok) { autoSaveState.value = 'need-reauth'; return; }
        const saved = await writeBlobToDir(autoSaveDirHandle, dayFolderName(new Date()), autoSaveFileName(meta), dataUrlToBlob(dataUrl));
        autoSaveState.value = 'granted';
        autoSaveErrorText.value = '';
        showToast('已自动保存到本地：' + saved);
      } catch (e) {
        autoSaveState.value = 'error';
        autoSaveErrorText.value = (e && (e.message || e.name)) || '未知错误';
        console.warn('自动保存失败', e);
        showToast('自动保存失败，可手动下载这张图');
      }
    }

    // 出图后自动下载到浏览器「下载」文件夹：不依赖 https，手机端与 http 访问同样可用
    // （Chrome 首次会询问一次「是否允许多个文件下载」，点允许后同会话内不再打扰）
    function autoDownloadImage(dataUrl, meta) {
      if (!autoDownloadEnabled.value || !dataUrl) return;
      try {
        const name = autoSaveFileName(meta);
        const a = document.createElement('a');
        a.href = dataUrl.startsWith('data:') ? dataUrl : 'data:image/png;base64,' + dataUrl;
        a.download = name;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast('已自动下载到浏览器下载文件夹：' + name);
      } catch (e) {
        console.warn('自动下载失败', e);
        showToast('自动下载失败，可手动下载这张图');
      }
    }

    function toggleAutoDownload() {
      autoDownloadEnabled.value = !autoDownloadEnabled.value;
      try { localStorage.setItem('auto_download', autoDownloadEnabled.value ? 'true' : 'false'); } catch (e) { }
      showToast(autoDownloadEnabled.value ? '已开启：出图后自动下载到浏览器下载文件夹' : '已关闭出图后自动下载');
    }

    // 在用户点击手势内续期文件夹权限：已授权时静默通过，不弹窗
    function renewAutoSavePermission() {
      if (!autoSaveEnabled.value || !autoSaveDirHandle) return;
      fsaEnsure(autoSaveDirHandle, true)
        .then(ok => { if (ok) { autoSaveState.value = 'granted'; } else { autoSaveState.value = 'need-reauth'; } })
        .catch(() => { autoSaveState.value = 'need-reauth'; });
    }

    function historyRecordFileName(record, idx) {
      const d = record && record.timestamp ? new Date(record.timestamp) : new Date();
      const stamp = '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '_' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
      const tag = String((record && record.prompt) || '').replace(/[\s\\/:*?"<>|]+/g, '').slice(0, 16) || '作品';
      return stamp + '_' + tag + '_' + String(idx + 1).padStart(3, '0') + '.png';
    }

    // 导出全部历史为一个 zip（全平台可用，兜住手机端与不支持自动保存的浏览器）
    async function exportAllHistoryZip() {
      if (!historyRecords.value.length) return;
      if (typeof JSZip === 'undefined') { await downloadAllHistoryFiles(); return; }
      exporting.value = true;
      exportProgress.value = 0;
      try {
        const zip = new JSZip();
        const folder = zip.folder('妮妮绘图作品');
        historyRecords.value.forEach((r, i) => {
          folder.file(historyRecordFileName(r, i), dataUrlToBlob(r.image));
        });
        const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, (m) => {
          exportProgress.value = Math.round(m.percent);
        });
        const d = new Date();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '妮妮绘图历史_' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.zip';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        showToast('已导出 ' + historyRecords.value.length + ' 张（zip 已在下载列表）');
      } catch (e) {
        showToast('导出失败：' + ((e && (e.message || e.name)) || '未知错误'));
      } finally {
        exporting.value = false;
        exportProgress.value = 0;
      }
    }

    // 把已有历史直接写进已授权的本地文件夹（存量图片一次性落盘）
    async function exportHistoryToDir() {
      if (!historyRecords.value.length) return;
      if (!autoSaveDirHandle) {
        await pickAutoSaveDir();
        if (!autoSaveDirHandle) return;
      }
      const ok = await fsaEnsure(autoSaveDirHandle, true);
      if (!ok) {
        autoSaveState.value = 'need-reauth';
        showToast('文件夹授权已失效，请重新选择一次保存位置');
        return;
      }
      exporting.value = true;
      exportProgress.value = 0;
      try {
        const total = historyRecords.value.length;
        for (let i = 0; i < total; i++) {
          const r = historyRecords.value[i];
          const when = r && r.timestamp ? new Date(r.timestamp) : new Date();
          await writeBlobToDir(autoSaveDirHandle, dayFolderName(when), historyRecordFileName(r, i), dataUrlToBlob(r.image));
          exportProgress.value = Math.round((i + 1) / total * 100);
        }
        showToast('已把 ' + total + ' 张历史写入本地文件夹');
      } catch (e) {
        showToast('导出失败：' + ((e && (e.message || e.name)) || '未知错误'));
      } finally {
        exporting.value = false;
        exportProgress.value = 0;
      }
    }

    // 暴打妮妮游戏交互逻辑
    function hitNini(event) {
      if (!generating.value) return;
      
      // 增加连击数
      niniHits.value++;
      
      // 触发受击动画状态
      niniIsHit.value = true;
      setTimeout(() => {
        niniIsHit.value = false;
      }, 150);

      // 计算相对鼠标的位置
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      
      // 随机台词与颜色
      const texts = ['-999!', '好痛！', 'Combo x' + niniHits.value + '!', '别打啦！', '画不完啦！', '暴击！'];
      const text = texts[Math.floor(Math.random() * texts.length)];
      const colors = ['#ff4757', '#ff6b81', '#ffa502', '#eccc68'];
      const color = colors[Math.floor(Math.random() * colors.length)];
      
      // 添加漂浮字粒子
      const pId = particleIdCounter++;
      hitParticles.value.push({
        id: pId,
        x: x + (Math.random() * 40 - 20), // 鼠标附近随机偏移
        y: y + (Math.random() * 20 - 10),
        text: text,
        color: color,
        angle: Math.random() * 30 - 15
      });
      
      // 1秒后自动销毁粒子
      setTimeout(() => {
        hitParticles.value = hitParticles.value.filter(p => p.id !== pId);
      }, 1000);
    }


    // 套用历史记录参数
    function applyHistoryRecord(record) {
      reuseParams(record.parameters || {});
      drawParams.prompt = record.prompt || '';
      currentTab.value = 'draw';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // 删除历史记录
    // 一键清空本地历史（只清作品记录，保留自动保存的文件夹授权）
    async function clearAllHistory() {
      const total = historyRecords.value.length;
      if (!total) return;
      if (!confirm('确定要清空本地历史里的 ' + total + ' 张作品吗？\n\n注意：服务器出图后 60 秒即删除、无法找回，清空前请确认已经下载或导出过。')) return;
      try {
        if (!db) await initDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction([storeName], 'readwrite');
          tx.objectStore(storeName).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = (e) => reject(e);
        });
        historyRecords.value = [];
        showToast('已清空 ' + total + ' 条本地历史记录');
      } catch (e) {
        showToast('清空失败：' + ((e && (e.message || e.name)) || '未知错误'));
      }
    }

    async function deleteHistoryRecord(record) {
      if (!confirm('确定要彻底删除该张生图成果吗？删除后文件将无法找回。')) return;
      
      try {
        await deleteFromDB(record.id);
        loadHistory();
      } catch (e) {
        alert('删除失败: ' + e.message);
      }
    }

    // ── Vibe Transfer 多图参考处理 ──────────────────────────────────────
    function addVibeRef() {
      if (drawParams.vibeRefs.length >= 6) {
        alert("最多支持 6 张氛围参考图！");
        return;
      }
      drawParams.vibeRefs.push({ image: null, strength: 0.6, extraction: 1.0, enabled: true, extracted: false, extracting: false, cacheHit: false });
    }

    function removeVibeRef(index) {
      drawParams.vibeRefs.splice(index, 1);
    }
    
    function clearAllVibeRefs() {
      drawParams.vibeRefs = [];
    }

    function triggerVibeUpload(index) {
      document.getElementById('vibeUpload_' + index).click();
    }
    
    function handleVibeUpload(event, index) {
      const file = event.target.files[0];
      if (!file) return;
      // 导入 .naiv4vibe / .vb / .json 文件（已提取的 VB，免编码费）
      if (/\.(naiv4vibe|vb|json)$/i.test(file.name) || file.type === 'application/json') {
        handleVibeFile(index, file);
        return;
      }
      const reader = new FileReader();
      reader.onload = async (e) => {
        const b64 = e.target.result;
        drawParams.vibeRefs[index].image = b64;
        drawParams.vibeRefs[index].cacheHit = false; // 先重置状态
        try {
          const res = await fetch('/api/check_vibe_cache', {
            method: 'POST',
            body: JSON.stringify({ image: b64 }),
            headers: {'Content-Type': 'application/json'}
          });
          const data = await res.json();
          if (data && data.hit) {
            drawParams.vibeRefs[index].cacheHit = true;
          }
        } catch(e) {
          console.error("Failed to check vibe cache", e);
        }
      };
      reader.readAsDataURL(file);
    }

    // 导入 .naiv4vibe（官方格式 novelai-vibe-transfer 或简化 {data}/{tensor}）
    function handleVibeFile(index, file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const obj = JSON.parse(e.target.result);
          let tensor = null, thumb = null;
          if (obj && obj.identifier === 'novelai-vibe-transfer' && obj.encodings) {
            const firstEnc = Object.values(obj.encodings)[0];
            if (firstEnc) {
              const inner = Object.values(firstEnc)[0];
              if (inner && inner.encoding) tensor = inner.encoding;
            }
            thumb = obj.thumbnail || null;
          } else if (obj && obj.data) {
            tensor = obj.data;
          } else if (obj && obj.tensor) {
            tensor = obj.tensor;
          }
          if (!tensor) { showToast("无法识别的 VB 文件格式"); return; }
          const vibe = drawParams.vibeRefs[index];
          vibe.tensor = tensor;
          vibe.extracted = true;
          vibe.cacheHit = true;
          vibe.isVbFile = true;
          if (thumb && !vibe.image) vibe.image = thumb;
          showToast("VB 导入成功！出图仅 +1 点，无需编码费");
        } catch (err) {
          console.error(err);
          showToast("VB 文件解析失败：" + (err.message || err));
        }
      };
      reader.readAsText(file);
    }

    // 导出 .naiv4vibe（官方 novelai-vibe-transfer 格式）
    function exportVibe(index) {
      const vibe = drawParams.vibeRefs[index];
      if (!vibe.tensor) { showToast("请先提取特征或导入 VB 后再导出"); return; }
      const obj = {
        identifier: "novelai-vibe-transfer",
        version: 1,
        type: "encoding",
        id: "vibe_" + (index + 1) + "_" + Date.now().toString(36),
        name: "vibe_" + (index + 1),
        createdAt: Date.now(),
        encodings: {
          [drawParams.model]: {
            "default": {
              encoding: vibe.tensor,
              params: { information_extracted: Number(vibe.extraction) }
            }
          }
        },
        importInfo: {
          model: drawParams.model,
          information_extracted: Number(vibe.extraction),
          strength: Number(vibe.strength)
        }
      };
      const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vibe_' + (index + 1) + '.naiv4vibe';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("VB 文件已导出（.naiv4vibe）");
    }

    function arrayBufferToBase64(buffer) {
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary);
    }
    
    function clearVibeImage(index) {
      const vibe = drawParams.vibeRefs[index];
      vibe.image = null;
      vibe.tensor = null;
      vibe.extracted = false;
      vibe.extracting = false;
      vibe.cacheHit = false;
      vibe.isVbFile = false;
    }
    
    // 真提取：调 9876 /api/vibe/extract → 9527 encode-vibe（扣 5 点未命中 / 1 点命中，返回二进制 tensor）
    async function extractVibe(index) {
      const vibe = drawParams.vibeRefs[index];
      if (!vibe.image) {
        showToast("请先上传参考图！");
        return;
      }
      if (vibe.extracted || vibe.extracting) return;
      vibe.extracting = true;
      try {
        const b64 = vibe.image.split(',')[1] || vibe.image;
        const token = localStorage.getItem('token') || '';
        const res = await fetch('/api/vibe/extract', {
          method: 'POST',
          headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token},
          body: JSON.stringify({
            image: b64,
            model: drawParams.model,
            information_extracted: Number(vibe.extraction)
          })
        });
        if (!res.ok) {
          let msg = "HTTP " + res.status;
          try {
            const err = await res.json();
            msg = err.error || err.detail || msg;
          } catch (e) {}
          showToast("提取失败：" + msg);
          vibe.extracting = false;
          return;
        }
        const buf = await res.arrayBuffer();
        vibe.tensor = arrayBufferToBase64(buf);
        vibe.extracted = true;
        vibe.cacheHit = true;
        vibe.isVbFile = false;
        showToast("VB特征提取成功！已缓存，出图仅 +1 点");
      } catch (e) {
        console.error(e);
        showToast("提取失败，请稍后再试或检查网络");
      }
      vibe.extracting = false;
    }

    // ── 多角色参考处理 ──────────────────────────────────────
    function addCharacterRef() {
      if (drawParams.characterRefs.length >= 6) {
        alert("最多支持 6 个角色同时控制！");
        return;
      }
      drawParams.characterRefs.push({ prompt: '', negativePrompt: '', x: 0.5, y: 0.5 });
    }
    
    function removeCharacterRef(index) {
      drawParams.characterRefs.splice(index, 1);
    }

    // ── 全局灯箱预览 ──────────────────────────────────────
    function openZoomPreview(imageOverride) {
      const targetImage = typeof imageOverride === 'string' ? imageOverride : currentImage.value;
      if (targetImage) {
        zoomImageUrl.value = targetImage;
      }
    }

    function viewHistoryZoom(record) {
      zoomImageUrl.value = record.image && record.image.startsWith('data:') ? record.image : 'data:image/png;base64,' + record.image;
    }

    // ── 工具函数 ─────────────────────────────────────────
    function getModelLabel(modelId) {
      const mapping = {
        'nai-diffusion-5-full': 'Nai 5 完整版',
        'nai-diffusion-5-curated': 'Nai 5 精选版',
        'nai-diffusion-4-5-full': 'Nai 4.5 完整版',
        'nai-diffusion-4-5-curated-preview': 'Nai 4.5 精选预览版',
        'nai-diffusion-4-full': 'Nai 4 完整版',
        'nai-diffusion-4-curated-preview': 'Nai 4 精选预览版',
        'nai-diffusion-3-standard': 'Nai 3 标准模型',
        'nai-diffusion-furry-3': 'Nai 3 Furry模型'
      };
      return mapping[modelId] || modelId;
    }

    // UI 折叠卡状态
    const uiState = reactive({
      basicParamsExpanded: true,
      bananaParamsExpanded: true,
      img2imgExpanded: false,
      vibeExpanded: false,
      charExpanded: false,
      preciseExpanded: false,
      extraParamsExpanded: false,
      dragOver: false,
      parsingMetadata: false,
      sizeDropdownOpen: false,
      showStyleModal: false
    });

    return {
      // 登录状态
      isLoggedIn,
      loginKey,
      rememberKey,
      loginError,
      isVerifying,
      loginBgUrl,
      pointsDisplay,
      currentTab,
      mobileMenuOpen,
      activePromptTab, // 新增：正向/画师/负向选项卡状态
      autoQualityTags, // 质量词预设开关
      
      // 生图参数
      drawParams,
      estimatedCost,
      isV5,
      pricing,
      tips,
      resolutionPresets,
      setResolution,
      customSize,
      sizePreset,
      modelOptions,
      currentModelOption,
      onSizePresetChange,
      clearReferenceImage,
      triggerUpload,
      handleImageUpload,
      clearReferenceImage,
      
      // Vibe Transfer
      addVibeRef,
      removeVibeRef,
      clearAllVibeRefs,
      triggerVibeUpload,
      handleVibeUpload,
      clearVibeImage,
      extractVibe,
      exportVibe,
      // 生图动作与结果
      currentImage,
      generating,
      loadingTip,
      resultParams,
      zoomImageUrl,
      translating,
      generateImage,
      downloadImage,
      downloadBananaImage,
      copyParameters,
      translatePrompt,
      openZoomPreview,
      
      // 画师库
      artists,
      artistSearchQuery,
      artistCategories,
      selectedArtistCategory,
      filteredArtists,
      addArtistPrompt,
      
      // 预设画风
      stylePresets,
      applyStylePreset,
      applyStylePresetFromModal,
      randomStylePresetToArtist,
      
      // 负面预设
      negativePresets,
      selectedNegativePreset,
      applyNegativePreset,
      
      // 角色
      gameCategories,
      characterSearchQuery,
      selectedGame,
      filteredCharacters,
      addCharacterPrompt,
      
      // 元数据解析
      uiState,
      parsedMetadata,
      metadataPreviewUrl,
      handleMetadataDrop,
      handleMetadataUpload,
      applyParsedMetadata,
      parsedCharacters,
      parsedSettings,

      // 本地解析记录（只存在客户浏览器，服务器不留存）
      metadataRecords,
      activeMetaRecordId,
      viewMetadataRecord,
      deleteMetadataRecord,
      clearMetadataRecords,
      formatMetaTime,

      // 图片意图选择窗（拖入/粘贴 → 图生图 / 氛围转移 / 角色参考 / 导入元数据）
      imageIntent,
      openImageIntent,
      closeImageIntent,
      pickImageIntent,
      applyImageIntentMetadata,
      onImageDragOver,
      onImageDragLeave,
      onImageDrop,

      // 历史记录
      historyRecords,
      downloadHistoryFile,
      downloadAllHistoryFiles,
      applyHistoryRecord,
      deleteHistoryRecord,
      clearAllHistory,
      viewHistoryZoom,
      
      // 基础
      logout,
      performLogin,
      siteConfig,
      getModelLabel,
      goToShop,
      
      // 新增功能
      darkMode,
      toggleDarkMode,
      batchMode,
      batchCount,
      autoGenMode,
      autoGenRunning,
      genCounter,
      randomPrompt,
      organizePrompt,
      exportConfig,
      importConfig,
      renderPromptHighlight,
      showToast,
      
      // 互动游戏
      niniHits,
      niniIsHit,
      hitParticles,
      hitNini,

      // 多角色
      addCharacterRef,
      removeCharacterRef,

      // Banana
      bananaParams,
      bananaGenerating,
      bananaImage,
      generateBanana,
      bananaCostBasedOnSize,

      // 自动保存到本地文件夹
      autoSaveSupported,
      autoSaveBlockReason,
      autoDownloadEnabled,
      toggleAutoDownload,
      autoSaveEnabled,
      autoSaveDirName,
      autoSaveState,
      autoSaveStateText,
      autoSaveErrorText,
      pickAutoSaveDir,
      toggleAutoSave,
      exporting,
      exportProgress,
      exportAllHistoryZip,
      exportHistoryToDir
    };
  }
}).mount('#app');
