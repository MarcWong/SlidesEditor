/* UI language toggle (中文 ⇄ English). The UI is written in Chinese; this maps
   each Chinese string to English. apply(root) translates text nodes and title
   attributes in place and can switch back, since originals are remembered. */
(() => {
  const EN = {
    // top bar
    '新建': 'New', '切换演示文稿': 'Switch deck', '新建演示文稿': 'New deck',
    '＋ 文本': '＋ Text', '插入文本框': 'Insert text box',
    '＋ 图片 ▾': '＋ Image ▾', '插入图片': 'Insert image',
    '＋ 视频 ▾': '＋ Video ▾', '插入视频': 'Insert video',
    '从文件上传…': 'Upload file…', '使用网址…': 'From URL…',
    '加粗 (⌘B)': 'Bold (⌘B)', '斜体 (⌘I)': 'Italic (⌘I)', '下划线 (⌘U)': 'Underline (⌘U)',
    '项目符号列表': 'Bulleted list', '编号列表': 'Numbered list',
    '减少缩进 (⇧Tab)': 'Outdent (⇧Tab)', '增加缩进 (Tab)': 'Indent (Tab)', '插入链接': 'Insert link',
    '正文色': 'Text colour', 'PUI 浅蓝': 'PUI light blue', '黑色': 'Black', '白色': 'White', '红色': 'Red', '绿色': 'Green',
    '颜色': 'Colour', '文字': 'Text', '背景': 'Background', '无背景': 'No background', '点击别处或按 Enter 应用': 'Applied when you click elsewhere or press Enter', '无效的颜色值': 'Invalid colour value',
    'PUI 蓝': 'PUI blue', 'CAI 青': 'CAI teal', '强调橙': 'Alert orange', '灰色': 'Grey',
    '清除格式': 'Clear formatting', '撤销 (⌘Z)': 'Undo (⌘Z)', '重做 (⇧⌘Z)': 'Redo (⇧⌘Z)',
    '▶ 预览': '▶ Preview', '在新标签页中播放': 'Present in a new tab',
    '导出 ▾': 'Export ▾', '导出为文件夹（exports/）': 'Export as folder (exports/)',
    '下载单文件 HTML（媒体内嵌）': 'Download single HTML (media inlined)',
    '切换语言': 'Switch language',
    '导入已有项目': 'Import an existing project', '导入 ▾': 'Import ▾',
    '从文件导入（ZIP / HTML / JSON）…': 'From files (ZIP / HTML / JSON)…', '从文件夹导入…': 'From a folder…',
    '下载 ZIP（可再次导入）': 'Download ZIP (can be imported again)',
    '浏览器存储': 'Browser storage',
    '未连接服务器：内容保存在此浏览器中。换电脑或清除网站数据前，请导出 ZIP 备份。':
      'No server: your work is stored in this browser. Download a ZIP as a backup before switching computers or clearing site data.',
    // sidebar
    '幻灯片': 'Slides', '＋ 新建页 ▾': '＋ New slide ▾',
    '内容页': 'Content', '章节页': 'Section', '小节页': 'Subsection',
    '标题页': 'Title', '感谢页': 'Thank you',
    '不编号': 'Unnumbered',
    '复制此页': 'Duplicate slide', '删除此页': 'Delete slide',
    '隐藏此页（预览和导出时跳过）': 'Hide slide (skipped in preview and export)', '取消隐藏': 'Show slide',
    // canvas
    '松开以插入图片 / 视频': 'Drop to insert image / video',
    '双击文本框编辑 · 拖拽移动 · 拖动控制点缩放 · 拖入图片/视频文件即可插入':
      'Double-click text to edit · drag to move · drag handles to resize · drop image/video files to insert',
    '章节页：Outline 自动生成，点击标题或当前章节名即可编辑':
      'Section: the outline is generated — click the heading or the current section name to edit',
    '小节页：点击章节 / 小节标题即可编辑': 'Subsection: click the section / subsection title to edit',
    // element panel
    '文本框': 'Text box', '图片': 'Image', '视频': 'Video',
    '宽': 'W', '高': 'H', '字号': 'Font size', '水平对齐': 'Align', '垂直对齐': 'Vertical',
    '左': 'Left', '居中': 'Center', '中': 'Middle', '右': 'Right', '上': 'Top', '下': 'Bottom',
    '样式': 'Style', '普通文本': 'Plain text', '灰色块 (block)': 'Grey block', '蓝色块 (example)': 'Blue block (example)',
    '橙色提示 (alert)': 'Orange alert', '注释 / 来源': 'Caption / source',
    '填充': 'Fit', '完整显示': 'Contain', '裁切填满': 'Cover (crop)', '拉伸': 'Stretch',
    '地址': 'Source', '替代文字': 'Alt text',
    '显示控制条': 'Show controls', '进入此页自动播放（静音）': 'Autoplay on this slide (muted)',
    '循环播放': 'Loop', '静音': 'Muted',
    '替换文件…': 'Replace file…', '恢复原始比例': 'Reset aspect ratio',
    '逐步显示（点击后出现，按图层顺序）': 'Reveal step by step (appears on click, in layer order)',
    '层级': 'Order', '动画': 'Animation', '置顶': 'To front', '上移': 'Forward', '下移': 'Backward', '置底': 'To back',
    // slide panel
    '类型': 'Type', '标题': 'Title', '目录名称': 'ToC name', '页面标题': 'Heading',
    '播放时显示为高亮当前章节的 Outline 页（同 \\AtBeginSection）。':
      'Presented as an outline slide highlighting this section (like \\AtBeginSection).',
    '播放时显示 “章节标题 + 小节标题” 的过渡页。': 'Presented as a “section + subsection title” divider slide.',
    '直接点击画布上的文字即可编辑。标题页日期留空则自动显示当天日期。':
      'Click the text on the canvas to edit it. Leave the date empty to show today’s date.',
    '此页不编号': 'Unnumbered',
    '文字颜色': 'Text colour',
    '先在画布上选中标题等文字中的一部分再选颜色；未选中时改整个标题。':
      'Select part of the title (or another text) on the canvas first; with nothing selected the whole title changes.',
    // deck panel
    '演示文稿': 'Deck', '页脚': 'Footer', '网页标题': 'Page title', '删除此演示文稿': 'Delete this deck',
    '快捷键': 'Shortcuts', '双击': 'Double-click', '编辑文本（选中该词）/ 替换图片': 'Edit text (selects the word) / replace media',
    '拖动空白处': 'Drag empty area', '框选元素': 'Select elements in a box',
    '⇧ 点击': '⇧ + click', '加选 / 减选元素': 'Add / remove from selection', '选中本页全部元素': 'Select all elements on the slide',
    '多个元素': 'Multiple elements',
    '拖动可一起移动；方向键微移，Delete 删除，⌘C / ⌘D 复制。': 'Drag to move them together; arrow keys nudge, Delete removes, ⌘C / ⌘D copy.',
    '删除元素': 'Delete element', '方向键': 'Arrow keys',
    '微移（⇧ ×10）；未选中时切换页': 'Nudge (⇧ ×10); change slide when nothing is selected',
    '复制元素 / 页面': 'Duplicate element / slide', '复制粘贴元素（可跨页）或带格式的文字': 'Copy / paste elements (across slides) or formatted text',
    '撤销 / 重做': 'Undo / redo', 'Alt 拖拽': 'Alt + drag', '关闭吸附': 'Disable snapping',
    '⇧ 缩放': '⇧ + resize', '切换锁定比例': 'Toggle aspect lock',
    '退出编辑 / 取消选择': 'Stop editing / deselect',
    // messages
    '未保存…': 'Unsaved…', '已保存': 'Saved', '保存失败：': 'Save failed: ', '加载失败：': 'Load failed: ',
    '上传': 'Uploading', '已上传': 'Uploaded', '上传失败：': 'Upload failed: ',
    '不支持的文件类型：': 'Unsupported file type: ',
    '章节 / 小节页不能放置元素，请换到内容页': 'Section / subsection slides can’t hold elements — use a content slide',
    '章节 / 小节页不能放置元素，转换后本页元素将被删除。继续？':
      'Section / subsection slides can’t hold elements; this slide’s elements will be removed. Continue?',
    '至少保留一页': 'A deck needs at least one slide',
    '链接地址': 'Link URL', '文件网址（https://…）': 'File URL (https://…)',
    '已复制元素': 'Element copied', '已导出到：': 'Exported to: ', '导出失败：': 'Export failed: ', '正在导出…': 'Exporting…',
    '正在导入…': 'Importing…', '导入失败：': 'Import failed: ', '已导入：': 'Imported: ', '缺少媒体文件：': 'missing media files: ',
    '未找到可导入的演示文稿（ZIP / HTML 导出或 JSON）': 'No deck found to import (ZIP / HTML export or JSON)',
    '删除演示文稿 “{name}”？此操作无法撤销。': 'Delete deck “{name}”? This cannot be undone.',
    '新演示文稿名称（字母、数字、中文、- 或 _）': 'New deck name (letters, digits, Chinese, - or _)',
    '名称只能包含字母、数字、中文、- 或 _': 'Names may only contain letters, digits, Chinese, - or _',
    // new-deck dialog and templates
    '名称': 'Name', '模版': 'Template', '取消': 'Cancel', '创建': 'Create',
    '字母、数字、中文、- 或 _': 'Letters, digits, Chinese, - or _',
    '请输入名称': 'Please enter a name', '已存在同名演示文稿': 'A deck with this name already exists',
    'CAI 组模版：蓝色标题栏、CAI 与斯图加特大学标志': 'CAI group template: blue title bar, CAI and University of Stuttgart logos',
    '全空白：无标志、无配色，只有一页标题页和一页内容页': 'Fully blank: no logos or colours, just a title slide and one content slide',
    'LOCCI 网站风格：网格底纹、黑色大标题、洋红强调色': 'LOCCI website style: grid paper, bold black titles, magenta accent',
    '更换模版只改变样式，不改动内容。': 'Changing the template only changes the styling, not the content.'
  };

  const KEY = 'cai-editor-lang';
  let lang;
  try { lang = localStorage.getItem(KEY); } catch {}
  if (lang !== 'en' && lang !== 'zh') lang = /^zh/i.test(navigator.language) ? 'zh' : 'en';

  const t = s => (lang === 'en' && EN[s] != null ? EN[s] : s);
  const orig = new WeakMap();   // text node → original Chinese text

  function apply(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement && n.parentElement.closest('#stage, .tpl-prev, script, style')) continue;
      if (!orig.has(n)) {
        const key = n.nodeValue.trim();
        if (!EN[key]) continue;
        orig.set(n, n.nodeValue);
      }
      const src = orig.get(n), key = src.trim();
      n.nodeValue = lang === 'en' ? src.replace(key, EN[key]) : src;
    }
    root.querySelectorAll('[title]').forEach(el => {
      if (el.closest('#stage')) return;
      if (!el.dataset.zhTitle) {
        if (!EN[el.title]) return;
        el.dataset.zhTitle = el.title;
      }
      el.title = t(el.dataset.zhTitle);
    });
  }

  function set(l) {
    lang = l;
    try { localStorage.setItem(KEY, l); } catch {}
    document.documentElement.lang = l === 'en' ? 'en' : 'zh-CN';
  }

  window.I18N = { t, apply, set, get lang() { return lang; } };
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
})();
