// The small Markdown of AI answers to HTML: headings, lists, paragraphs, **bold**, *italic*, `code`.
// HTML in the text is escaped first, so the result is safe for v-html.
// ponytail: nested lists come out flat; take a library (marked + DOMPurify) if answers need more
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const inline = (s) => escape(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');

export function markdownToHtml(text) {
    const html = [];
    let list = null;  // 'ul' | 'ol' while inside a list
    let paragraph = [];
    const flush = () => {
        if (paragraph.length) html.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
        paragraph = [];
    };
    const closeList = () => {
        if (list) html.push(`</${list}>`);
        list = null;
    };
    for (const raw of text.split('\n')) {
        const line = raw.trim();
        let m;
        if (!line) {
            flush();
            closeList();
        } else if ((m = line.match(/^(#{1,6})\s+(.*)/))) {
            flush();
            closeList();
            const level = Math.min(m[1].length + 3, 6);  // the dialog has its own title: # is a small heading
            html.push(`<h${level}>${inline(m[2])}</h${level}>`);
        } else if ((m = line.match(/^(?:([-*•])|(\d+)[.)])\s+(.*)/))) {
            flush();
            const kind = m[1] ? 'ul' : 'ol';
            if (list !== kind) {
                closeList();
                html.push(kind === 'ol' ? `<ol start="${m[2]}">` : '<ul>');  // a numbered item after a paragraph keeps its number
                list = kind;
            }
            html.push(`<li>${inline(m[3])}</li>`);
        } else {
            closeList();
            paragraph.push(line);
        }
    }
    flush();
    closeList();
    return html.join('');
}
