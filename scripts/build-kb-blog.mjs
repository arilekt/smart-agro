/**
 * scripts/build-kb-blog.mjs
 * Compiles all Markdown files in docs/resources/*.md (excluding README.md)
 * into data/kb-blog.json for the editorial Blog/KB section on the website.
 */

import fs from 'node:fs';
import path from 'node:path';

const RESOURCES_DIR = 'docs/resources';
const OUTPUT_FILE = 'data/kb-blog.json';

const ARTICLE_META = {
  'case-study-cocoa-valley-nan': {
    category: 'case-study',
    categoryLabel: 'กรณีศึกษาโกโก้ไทย',
    order: 1,
    featured: true,
    readTag: 'YouTube Case Study',
    summary: 'ถอดโมเดลคุณมนูญ ทนะวัง จากพื้นที่เริ่มต้น ~10 ไร่สู่ระบบนิเวศธุรกิจ 100 ล้าน: ต้นน้ำ–กลางน้ำ–ปลายน้ำ, สกินแคร์ Cocoa Butter, เปลือกโกโก้ย้อมผ้า และข้อเทียบทำเลปัว vs สว่างแดนดิน',
    tags: ['โกโก้', 'น่าน', 'Tree-to-Bar', 'Zero-Waste', 'กรณีศึกษา']
  },
  'case-study-cocoa-nangua-phetchabun': {
    category: 'case-study',
    categoryLabel: 'กรณีศึกษาโกโก้ไทย',
    order: 2,
    featured: true,
    readTag: 'YouTube Case Study',
    summary: 'โมเดลคุณต้น ประเสริฐ ไกนอก (โกโก้นางั่ว เพชรบูรณ์): นิยามโกโก้เป็น "พืชบำนาญ", โครงสร้างวิสาหกิจชุมชนคู่บริษัท, 4 สินค้า Tree-to-Bar และมาตรฐานประกวด COE อิตาลี',
    tags: ['โกโก้', 'เพชรบูรณ์', 'พืชบำนาญ', 'วิสาหกิจชุมชน', 'COE']
  },
  'case-study-maha-amnat-banna-cacao': {
    category: 'case-study',
    categoryLabel: 'กรณีศึกษาโกโก้ไทย',
    order: 3,
    featured: false,
    readTag: 'YouTube Case Study',
    summary: 'เรื่องราว "พี่เก่ง" จ.ปราจีนบุรี (มหาอำนาจบ้านนา Thai PBS) เปลี่ยนจากสวนยางพาราเชิงเดี่ยวราคตก มาปลูกและแปรรูปโกโก้ครบวงจรระดับครอบครัว',
    tags: ['โกโก้', 'ปราจีนบุรี', 'หนีพืชเชิงเดี่ยว', 'แปรรูปเอง']
  },
  'case-study-hompandin-thai-cacao-6-regions': {
    category: 'case-study',
    categoryLabel: 'กรณีศึกษาโกโก้ไทย',
    order: 4,
    featured: false,
    readTag: 'YouTube Case Study',
    summary: 'รายการหอมแผ่นดิน ธ.ก.ส. EP.08 "โกโก้ยิ่งกว่าโก้": จุดขายโกโก้ไทย Single Origin 6 ภูมิภาคที่คงไขมันดีแท้ และบทบาท ธ.ก.ส. หนุนเกษตรกรหัวขบวน',
    tags: ['โกโก้', 'Single Origin', 'ธ.ก.ส.', 'Terroir']
  },
  'chocolasia-machines': {
    category: 'cacao-tech',
    categoryLabel: 'โกโก้ & เครื่องจักร',
    order: 5,
    featured: true,
    readTag: 'Equipment & Capex',
    summary: 'ตารางราคาและสเปกเครื่องคั่ว กะเทาะ โม่ Melanger ไฟบ้าน 220V (Chocolasia) พร้อมชุดจัดสเปกที่เหมาะกับโซนโรงแปรรูป 1 ไร่และระบบ Solar Hybrid',
    tags: ['เครื่องจักร', '220V', 'Chocolasia', 'Bean-to-Bar', 'งบลงทุน']
  },
  'chocolasia-full-guide': {
    category: 'cacao-tech',
    categoryLabel: 'โกโก้ & เครื่องจักร',
    order: 6,
    featured: false,
    readTag: 'Production Guide',
    summary: 'คู่มือโกโก้ฉบับเต็มจาก Chocolasia: จุดรับซื้อทั่วไทย, คอร์สหมักโกโก้และ Bean-to-Bar ที่นนทบุรี, สเปกพันธุ์ชุมพร 1 และดัชนี 43 บทความวิชาการ',
    tags: ['โกโก้', 'พันธุ์ชุมพร 1', 'หมักโกโก้', 'คอร์สเรียน']
  },
  'peaberrythai-coffee-kb': {
    category: 'coffee-vanilla',
    categoryLabel: 'กาแฟ • วานิลลา • พืชเสริม',
    order: 7,
    featured: false,
    readTag: 'Coffee Playbook',
    summary: 'โครงสร้างธุรกิจกาแฟตั้งแต่ต้นน้ำ โรงคั่ว OEM (Giesen/SGS) ศูนย์ซ่อม 18 สาขา ระดับคั่ว 5 ระดับ และข้อควรระวังเรื่องน้ำบาดาลอีสานกับเครื่องชงเอสเพรสโซ',
    tags: ['กาแฟ', 'โรบัสต้า', 'Peaberry', 'OEM', 'น้ำบาดาล']
  },
  'baanlaesuan-vanilla-kb': {
    category: 'coffee-vanilla',
    categoryLabel: 'กาแฟ • วานิลลา • พืชเสริม',
    order: 8,
    featured: true,
    readTag: 'High-Value Crop',
    summary: 'สูตรโรงเรือนวานิลลา 100 ตร.ม. (1,000+ ต้น), ซาแรน 70%, วิธีผสมเกสรมือช่วง 08:00–12:00 น., SOP บ่มฝัก 5–6 เดือน และราคาตลาดเกรด A 20,000 บ./กก.',
    tags: ['วานิลลา', 'โรงเรือน', 'ผสมเกสร', 'บ่มฝัก', 'พืชทำเงิน']
  },
  'baanlaesuan-hydro-and-kitchen-garden-kb': {
    category: 'coffee-vanilla',
    categoryLabel: 'กาแฟ • วานิลลา • พืชเสริม',
    order: 9,
    featured: false,
    readTag: 'Integrated Farm',
    summary: 'เปรียบเทียบระบบปลูกผักไฮโดรโปนิกส์ (DFT vs NFT vs Aquaponics), พืชสวนครัวสำหรับดินทรายอีสาน และเทคนิคพอลิเมอร์รองก้นหลุมช่วยกล้าไม้รอดหน้าแล้ง',
    tags: ['ไฮโดรโปนิกส์', 'ผักสวนครัว', 'ดินทราย', 'พอลิเมอร์']
  },
  'zero-waste-biochar-compost-kb': {
    category: 'soil-zerowaste',
    categoryLabel: 'Zero-Waste & ปรับปรุงดิน',
    order: 10,
    featured: true,
    readTag: 'Circular Farm',
    summary: 'จัดการเปลือกโกโก้ (70–75% ของผลสด), เตาเผาถ่านไร้ควัน TLUD ถัง 200 ลิตร + น้ำส้มควันไม้, ปุ๋ยหมักไม่พลิกกองแม่โจ้ผสมมูลวัว+Biochar และน้ำหมัก PSB',
    tags: ['Zero-Waste', 'Biochar', 'เตาไร้ควัน', 'ปุ๋ยหมักแม่โจ้', 'เปลือกโกโก้']
  },
  'premium-d2c-and-export-playbook': {
    category: 'business-standards',
    categoryLabel: 'ธุรกิจ D2C • ส่งออก • มาตรฐาน',
    order: 11,
    featured: true,
    readTag: 'Go-To-Market',
    summary: 'กลยุทธ์สินค้า High Value-to-Weight ขายตรงกลุ่มพรีเมียม กทม. และต่างประเทศ, เส้นทาง GAP → อย./GMP → DITP/THAIFEX และข้อได้เปรียบ EUDR จากโฉนดปี 2551',
    tags: ['D2C', 'ส่งออก', 'EUDR', 'อย./GMP', 'พรีเมียม']
  },
  'baanlaesuan-technical-playbook': {
    category: 'business-standards',
    categoryLabel: 'ธุรกิจ D2C • ส่งออก • มาตรฐาน',
    order: 12,
    featured: false,
    readTag: 'Technical SOP',
    summary: 'สรุปเจาะลึก 10 คู่มือเทคนิคสำคัญ: เกณฑ์รับรอง GAP/GMP Codex, จำนวนต้นไม้ต่อไร่เพื่อเสียภาษีเกษตร 0.01%, โซลาร์ DC vs Hybrid และข้อควรรู้เจาะบาดาลอีสาน',
    tags: ['GAP', 'ภาษีเกษตร 0.01%', 'โซลาร์เซลล์', 'บาดาล', 'ห่มดิน']
  },
  'baanlaesuan-garden-farm-index': {
    category: 'reference-index',
    categoryLabel: 'สารบัญแหล่งอ้างอิง',
    order: 13,
    featured: false,
    readTag: 'Curated Index',
    summary: 'รวมลิงก์บทความคัดสรรเด่น 5 หมวดจาก Baanlaesuan Garden & Farm สำหรับเปิดอ้างอิงเร็วในงานสวน',
    tags: ['สารบัญ', 'Baanlaesuan', 'อ้างอิง']
  },
  'baanlaesuan-complete-catalog': {
    category: 'reference-index',
    categoryLabel: 'สารบัญแหล่งอ้างอิง',
    order: 14,
    featured: false,
    readTag: '685 Articles Archive',
    summary: 'สารบัญบทความเขียนทั้งหมด 685 เรื่องจาก post-sitemap.xml ของ Baanlaesuan Garden & Farm จัดหมวด 8 กลุ่มพร้อมลิงก์ตรงครบทุกหน้า',
    tags: ['สารบัญครบ', '685 บทความ', 'Baanlaesuan']
  }
};

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInline(raw) {
  let s = escapeHtml(raw);
  // Inline code first (protect content inside backticks)
  const codeSlots = [];
  s = s.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSlots.length;
    codeSlots.push(`<code>${code}</code>`);
    return `@@CODE${idx}@@`;
  });
  // Markdown links [text](url)
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  // Bare URLs not already inside href="..."
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  // Bold & italic
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Restore code slots
  s = s.replace(/@@CODE(\d+)@@/g, (_, i) => codeSlots[Number(i)]);
  return s;
}

function slugifyHeading(text, index) {
  return `sec-${index}`;
}

function parseTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map(c => c.trim());
}

function isTableSeparator(line) {
  return /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(line);
}

function markdownToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let title = '';
  const toc = [];
  const out = [];
  let i = 0;
  let headingCounter = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Blank line
    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      out.push(`<pre class="kb-pre"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr class="kb-hr" />');
      i++;
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const rawText = hMatch[2].trim();
      if (level === 1 && !title) {
        title = rawText.replace(/\*\*/g, '');
        i++;
        continue;
      }
      headingCounter++;
      const id = slugifyHeading(rawText, headingCounter);
      if (level === 2) {
        toc.push({ id, text: rawText.replace(/\*\*/g, '').replace(/`([^`]+)`/g, '$1') });
      }
      const tag = `h${Math.min(level, 4)}`;
      out.push(`<${tag} id="${id}" class="kb-h${level}">${formatInline(rawText)}</${tag}>`);
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote class="kb-quote">${qLines.map(formatInline).join('<br />')}</blockquote>`);
      continue;
    }

    // Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(trimmed);
      i += 2; // skip header + separator
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers.map(h => `<th>${formatInline(h)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${formatInline(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
      out.push(`<div class="table-wrap kb-table-wrap"><table class="exec-table">${thead}${tbody}</table></div>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const indent = lines[i].match(/^(\s*)/)[1].length;
        const text = lines[i].replace(/^\s*[-*+]\s+/, '').trim();
        items.push({ indent, text });
        i++;
      }
      const liHtml = items.map(it =>
        `<li${it.indent >= 2 ? ' class="kb-sub-li"' : ''}>${formatInline(it.text)}</li>`
      ).join('');
      out.push(`<ul class="kb-list">${liHtml}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, '').trim();
        items.push(text);
        i++;
      }
      out.push(`<ol class="kb-olist">${items.map(t => `<li>${formatInline(t)}</li>`).join('')}</ol>`);
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('```') &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    if (pLines.length > 0) {
      out.push(`<p class="kb-p">${pLines.map(formatInline).join(' ')}</p>`);
    }
  }

  return { title, toc, html: out.join('\n') };
}

function estimateReadMinutes(md) {
  // Thai + English approximate reading speed (~900 chars/min for technical reading)
  const plain = md.replace(/https?:\/\/\S+/g, '').replace(/[#*|>`_\-\[\]()]/g, '');
  return Math.max(2, Math.min(25, Math.round(plain.length / 900)));
}

function build() {
  const files = fs
    .readdirSync(RESOURCES_DIR)
    .filter(f => f.endsWith('.md') && f.toLowerCase() !== 'readme.md');

  const articles = files.map(file => {
    const slug = file.replace(/\.md$/, '');
    const fullPath = path.join(RESOURCES_DIR, file);
    const md = fs.readFileSync(fullPath, 'utf8');
    const parsed = markdownToHtml(md);
    const meta = ARTICLE_META[slug] || {
      category: 'reference-index',
      categoryLabel: 'คลังความรู้ทั่วไป',
      order: 99,
      featured: false,
      readTag: 'Knowledge Base',
      summary: parsed.title || slug,
      tags: ['KB']
    };

    return {
      slug,
      sourceFile: `docs/resources/${file}`,
      title: parsed.title || slug,
      category: meta.category,
      categoryLabel: meta.categoryLabel,
      readTag: meta.readTag,
      featured: Boolean(meta.featured),
      order: meta.order,
      readMinutes: estimateReadMinutes(md),
      summary: meta.summary,
      tags: meta.tags,
      toc: parsed.toc,
      html: parsed.html
    };
  });

  articles.sort((a, b) => a.order - b.order);

  const categories = [
    { id: 'all', label: 'ทั้งหมด' },
    { id: 'case-study', label: 'กรณีศึกษาโกโก้ไทย' },
    { id: 'cacao-tech', label: 'โกโก้ & เครื่องจักร' },
    { id: 'coffee-vanilla', label: 'กาแฟ • วานิลลา • พืชเสริม' },
    { id: 'soil-zerowaste', label: 'Zero-Waste & ปรับปรุงดิน' },
    { id: 'business-standards', label: 'ธุรกิจ D2C • ส่งออก • มาตรฐาน' },
    { id: 'reference-index', label: 'สารบัญแหล่งอ้างอิง' }
  ];

  const payload = {
    generatedAt: new Date().toISOString(),
    totalArticles: articles.length,
    categories,
    articles
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`KB_BLOG_BUILT | articles=${articles.length} output=${OUTPUT_FILE} bytes=${fs.statSync(OUTPUT_FILE).size}`);
}

build();
