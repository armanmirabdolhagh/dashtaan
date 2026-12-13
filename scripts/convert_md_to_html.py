import re
import html
import sys

def md_to_html(md_text):
    lines = md_text.split('\n')
    html_out = []
    
    in_code_block = False
    code_block_lines = []
    
    in_table = False
    table_lines = []
    
    in_ul = False
    in_ol = False
    
    def flush_list():
        nonlocal in_ul, in_ol
        if in_ul:
            html_out.append('</ul>')
            in_ul = False
        if in_ol:
            html_out.append('</ol>')
            in_ol = False

    def inline_format(text):
        text = html.escape(text)
        # Bold: **text**
        text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
        # Italic: *text*
        text = re.sub(r'(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)', r'<em>\1</em>', text)
        # Inline code: `text`
        text = re.sub(r'`(.+?)`', r'<code style="background-color: #f0f0f0; padding: 2px 4px; border-radius: 4px; font-family: monospace;">\1</code>', text)
        # Links: [text](url)
        text = re.sub(r'\[(.+?)\]\((https?://[^\s\)]+)\)', r'<a href="\2">\1</a>', text)
        # File links: [text](file://...)
        text = re.sub(r'\[(.+?)\]\((file://[^\s\)]+)\)', r'<a href="\2">\1</a>', text)
        return text

    def process_table(lines):
        if not lines:
            return ""
        rows = [l.strip() for l in lines if l.strip()]
        if len(rows) < 2:
            return "<br>".join(lines)
        
        header_cells = [c.strip() for c in rows[0].strip('|').split('|')]
        body_rows = []
        for r in rows[2:]:
            cells = [c.strip() for c in r.strip('|').split('|')]
            body_rows.append(cells)
            
        out = ['<table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; width: 100%; margin: 16px 0; border: 1px solid #ccc;">']
        out.append('  <thead>\n    <tr style="background-color: #f5f5f5;">')
        for c in header_cells:
            out.append(f'      <th style="border: 1px solid #ccc; text-align: left; padding: 8px;">{inline_format(c)}</th>')
        out.append('    </tr>\n  </thead>')
        out.append('  <tbody>')
        for r in body_rows:
            out.append('    <tr>')
            for i in range(len(header_cells)):
                val = r[i] if i < len(r) else ""
                val = re.sub(r'<br\s*/?>', '\n', val)
                formatted_lines = [inline_format(l) for l in val.split('\n')]
                val_html = "<br/>".join(formatted_lines)
                out.append(f'      <td style="border: 1px solid #ccc; vertical-align: top; padding: 8px;">{val_html}</td>')
            out.append('    </tr>')
        out.append('  </tbody>\n</table>')
        return "\n".join(out)

    i = 0
    while i < len(lines):
        line = lines[i]
        
        if line.strip().startswith('```'):
            if in_code_block:
                in_code_block = False
                escaped_code = html.escape('\n'.join(code_block_lines))
                html_out.append(f'<pre style="background-color: #f8f9fa; border: 1px solid #e9ecef; padding: 12px; border-radius: 6px; font-family: monospace; font-size: 13px; overflow-x: auto;"><code>{escaped_code}</code></pre>')
                code_block_lines = []
            else:
                flush_list()
                if in_table:
                    html_out.append(process_table(table_lines))
                    table_lines = []
                    in_table = False
                in_code_block = True
            i += 1
            continue
            
        if in_code_block:
            code_block_lines.append(line)
            i += 1
            continue

        if line.strip().startswith('|') and line.strip().endswith('|'):
            flush_list()
            in_table = True
            table_lines.append(line)
            i += 1
            continue
        else:
            if in_table:
                html_out.append(process_table(table_lines))
                table_lines = []
                in_table = False

        stripped = line.strip()

        if not stripped:
            flush_list()
            i += 1
            continue

        if stripped in ['---', '***', '___']:
            flush_list()
            html_out.append('<hr style="border: none; border-top: 1px solid #e0e0e0; margin: 24px 0;"/>')
            i += 1
            continue

        if stripped.startswith('# '):
            flush_list()
            html_out.append(f'<h1 style="color: #1a1a1a; font-family: sans-serif; margin-top: 28px; margin-bottom: 12px;">{inline_format(stripped[2:])}</h1>')
            i += 1
            continue
        if stripped.startswith('## '):
            flush_list()
            html_out.append(f'<h2 style="color: #2c3e50; font-family: sans-serif; margin-top: 24px; margin-bottom: 10px; border-bottom: 1px solid #eee; padding-bottom: 6px;">{inline_format(stripped[3:])}</h2>')
            i += 1
            continue
        if stripped.startswith('### '):
            flush_list()
            html_out.append(f'<h3 style="color: #34495e; font-family: sans-serif; margin-top: 20px; margin-bottom: 8px;">{inline_format(stripped[4:])}</h3>')
            i += 1
            continue
        if stripped.startswith('#### '):
            flush_list()
            html_out.append(f'<h4 style="color: #4a5568; font-family: sans-serif; margin-top: 16px; margin-bottom: 6px;">{inline_format(stripped[5:])}</h4>')
            i += 1
            continue

        if stripped.startswith('> '):
            flush_list()
            quote_text = inline_format(stripped[2:])
            html_out.append(f'<blockquote style="border-left: 4px solid #4a90e2; padding-left: 12px; margin: 12px 0; color: #555; font-style: italic;">{quote_text}</blockquote>')
            i += 1
            continue

        if stripped.startswith('* ') or stripped.startswith('- '):
            if in_ol:
                flush_list()
            if not in_ul:
                html_out.append('<ul style="margin: 8px 0; padding-left: 24px; line-height: 1.6;">')
                in_ul = True
            content = inline_format(stripped[2:])
            html_out.append(f'  <li style="margin-bottom: 4px;">{content}</li>')
            i += 1
            continue

        m_ol = re.match(r'^(\d+)\.\s+(.*)', stripped)
        if m_ol:
            if in_ul:
                flush_list()
            if not in_ol:
                html_out.append('<ol style="margin: 8px 0; padding-left: 24px; line-height: 1.6;">')
                in_ol = True
            content = inline_format(m_ol.group(2))
            html_out.append(f'  <li style="margin-bottom: 4px;">{content}</li>')
            i += 1
            continue

        flush_list()
        html_out.append(f'<p style="line-height: 1.6; margin: 8px 0; color: #222;">{inline_format(line)}</p>')
        i += 1

    flush_list()
    if in_table:
        html_out.append(process_table(table_lines))

    full_html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Lunavi vs. Dashtan: Comprehensive Technical, Architectural, Clinical & UX Analysis</title>
<style>
body {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #222;
    line-height: 1.6;
    max-width: 900px;
    margin: 40px auto;
    padding: 0 20px;
}}
table {{
    border-collapse: collapse;
    width: 100%;
    margin: 20px 0;
}}
th, td {{
    border: 1px solid #ddd;
    padding: 10px;
    text-align: left;
}}
th {{
    background-color: #f8f9fa;
}}
pre {{
    background-color: #f8f9fa;
    padding: 14px;
    border-radius: 6px;
    overflow-x: auto;
}}
code {{
    font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, Courier, monospace;
}}
</style>
</head>
<body>
{"".join(html_out)}
</body>
</html>
"""
    return full_html

if __name__ == '__main__':
    src = sys.argv[1]
    dst = sys.argv[2]
    with open(src, 'r', encoding='utf-8') as f:
        content = f.read()
    html_res = md_to_html(content)
    with open(dst, 'w', encoding='utf-8') as f:
        f.write(html_res)
    print(f"Converted {len(content)} md chars to {len(html_res)} html chars.")
