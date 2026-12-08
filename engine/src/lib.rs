use std::cell::RefCell;
use std::cmp::Ordering;
use std::collections::BTreeSet;

const MAGIC: &[u8] = b"SSDB";
const FORMAT_VERSION: u32 = 2;
const FIELD_WEIGHTS: [f64; 6] = [4.0, 3.0, 3.0, 2.5, 1.5, 1.0];
const FUZZY_CAP: usize = 40;
const KEEP_DOUBLE: &[&str] = &["ll", "ss", "zz", "ff"];
const STOPWORDS: &[&str] = &[
    "a", "an", "and", "the", "of", "to", "in", "on", "at", "by", "for", "with", "or", "if", "so",
    "is", "it", "be", "me", "my", "i", "do", "does", "how", "what", "why", "can", "this", "that",
];
const IRREGULAR: &[(&str, &str)] = &[
    ("went", "go"), ("gone", "go"), ("got", "get"), ("gotten", "get"), ("paid", "pay"),
    ("paying", "pay"), ("sent", "send"), ("lost", "lose"), ("bought", "buy"), ("made", "make"),
    ("took", "take"), ("taken", "take"), ("ran", "run"), ("wrote", "write"), ("written", "write"),
    ("brought", "bring"), ("found", "find"), ("held", "hold"), ("kept", "keep"), ("left", "leave"),
    ("chose", "choose"), ("chosen", "choose"), ("began", "begin"), ("begun", "begin"),
];

struct Reader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    fn u32(&mut self) -> u32 {
        let o = self.pos;
        self.pos += 4;
        u32::from_le_bytes([self.data[o], self.data[o + 1], self.data[o + 2], self.data[o + 3]])
    }

    fn bytes(&mut self) -> &'a [u8] {
        let n = self.u32() as usize;
        let slice = &self.data[self.pos..self.pos + n];
        self.pos += n;
        slice
    }

    fn str(&mut self) -> &'a str {
        std::str::from_utf8(self.bytes()).unwrap_or("")
    }

    fn skip(&mut self) {
        let n = self.u32() as usize;
        self.pos += n;
    }
}

struct Db {
    data: Vec<u8>,
    items: Vec<u32>,
    terms: Vec<u32>,
    postings: usize,
    synonyms: Vec<(String, Vec<String>)>,
}

impl Db {
    fn open(data: Vec<u8>) -> Result<Db, &'static str> {
        if data.len() < 8 || &data[0..4] != MAGIC {
            return Err("not a specsearch database");
        }
        let mut r = Reader { data: &data, pos: 4 };
        if r.u32() != FORMAT_VERSION {
            return Err("unsupported database version");
        }
        let n_items = r.u32() as usize;
        let mut items = Vec::with_capacity(n_items);
        for _ in 0..n_items {
            items.push(r.pos as u32);
            for _ in 0..4 {
                r.skip();
            }
        }
        let n_terms = r.u32() as usize;
        let mut terms = Vec::with_capacity(n_terms);
        for _ in 0..n_terms {
            terms.push(r.pos as u32);
            r.skip();
            r.pos += 8;
        }
        let n_postings = r.u32() as usize;
        let postings = r.pos;
        r.pos += 4 * n_postings;
        let n_syn = r.u32() as usize;
        let mut synonyms = Vec::with_capacity(n_syn);
        for _ in 0..n_syn {
            let key = normalize(r.str());
            let n_alt = r.u32() as usize;
            let mut alts = Vec::with_capacity(n_alt);
            for _ in 0..n_alt {
                alts.push(normalize(r.str()));
            }
            synonyms.push((key, alts));
        }
        Ok(Db { data, items, terms, postings, synonyms })
    }

    fn reader_at(&self, pos: usize) -> Reader<'_> {
        Reader { data: &self.data, pos }
    }

    fn posting(&self, p: usize) -> u32 {
        let o = self.postings + 4 * p;
        u32::from_le_bytes([self.data[o], self.data[o + 1], self.data[o + 2], self.data[o + 3]])
    }

    fn term_ranges(&self, needle: &[u8]) -> Vec<(usize, usize)> {
        let (mut lo, mut hi) = (0usize, self.terms.len());
        while lo < hi {
            let mid = (lo + hi) / 2;
            if self.reader_at(self.terms[mid] as usize).bytes() < needle {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        let mut ranges = Vec::new();
        for i in lo..self.terms.len() {
            let mut r = self.reader_at(self.terms[i] as usize);
            let term = r.bytes();
            if !term.starts_with(needle) {
                break;
            }
            let start = r.u32() as usize;
            let count = r.u32() as usize;
            ranges.push((start, count));
        }
        ranges
    }

    fn item(&self, k: usize) -> [&str; 4] {
        let mut r = self.reader_at(self.items[k] as usize);
        [r.str(), r.str(), r.str(), r.str()]
    }

    fn item_id(&self, k: usize) -> &str {
        self.reader_at(self.items[k] as usize).str()
    }
}

fn fold_accent(c: char) -> char {
    match c {
        'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' => 'a',
        'ç' => 'c',
        'è' | 'é' | 'ê' | 'ë' => 'e',
        'ì' | 'í' | 'î' | 'ï' => 'i',
        'ñ' => 'n',
        'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ø' => 'o',
        'ù' | 'ú' | 'û' | 'ü' => 'u',
        'ý' | 'ÿ' => 'y',
        other => other,
    }
}

fn normalize(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut pending_space = false;
    for lowered in text.chars().flat_map(|c| c.to_lowercase()) {
        let c = fold_accent(lowered);
        if c.is_alphanumeric() || c == '-' {
            if pending_space && !out.is_empty() {
                out.push(' ');
            }
            pending_space = false;
            out.push(c);
        } else {
            pending_space = true;
        }
    }
    out
}

fn push_min3(out: &mut Vec<String>, value: String) {
    if value.chars().count() >= 3 && !out.contains(&value) {
        out.push(value);
    }
}

fn undouble(stem: &str) -> Option<String> {
    let chars: Vec<char> = stem.chars().collect();
    let n = chars.len();
    if n > 2 && chars[n - 1] == chars[n - 2] {
        let pair: String = chars[n - 2..].iter().collect();
        if !KEEP_DOUBLE.contains(&pair.as_str()) {
            return Some(chars[..n - 1].iter().collect());
        }
    }
    None
}

fn lemma_candidates(word: &str) -> Vec<String> {
    let mut out = vec![word.to_string()];
    let len = word.chars().count();
    if let Some((_, base)) = IRREGULAR.iter().find(|(w, _)| *w == word) {
        push_min3(&mut out, base.to_string());
    }
    if len > 5 && word.ends_with("ing") {
        let stem = &word[..word.len() - 3];
        push_min3(&mut out, stem.to_string());
        push_min3(&mut out, format!("{}e", stem));
        if let Some(u) = undouble(stem) {
            push_min3(&mut out, u);
        }
        if stem.ends_with("ll") {
            push_min3(&mut out, stem[..stem.len() - 1].to_string());
        }
    } else if len > 4 && word.ends_with("ied") {
        push_min3(&mut out, format!("{}y", &word[..word.len() - 3]));
    } else if len > 4 && word.ends_with("ed") {
        let stem = &word[..word.len() - 2];
        push_min3(&mut out, stem.to_string());
        push_min3(&mut out, format!("{}e", stem));
        if let Some(u) = undouble(stem) {
            push_min3(&mut out, u);
        }
        if stem.ends_with("ll") {
            push_min3(&mut out, stem[..stem.len() - 1].to_string());
        }
    } else if len > 4 && word.ends_with("ies") {
        push_min3(&mut out, format!("{}y", &word[..word.len() - 3]));
    } else if len > 4 && word.ends_with("es") {
        push_min3(&mut out, word[..word.len() - 2].to_string());
        push_min3(&mut out, word[..word.len() - 1].to_string());
    } else if len > 3 && word.ends_with('s') && !word.ends_with("ss") {
        push_min3(&mut out, word[..word.len() - 1].to_string());
    }
    out
}

fn push_unique(out: &mut Vec<String>, value: String, word: &str) {
    if value != word && !out.contains(&value) {
        out.push(value);
    }
}

fn typo_variants(word: &str) -> Vec<String> {
    let chars: Vec<char> = word.chars().collect();
    let n = chars.len();
    if n < 4 {
        return Vec::new();
    }
    let mut out = Vec::new();
    for i in 0..n - 1 {
        let mut swapped = chars.clone();
        swapped.swap(i, i + 1);
        push_unique(&mut out, swapped.iter().collect(), word);
    }
    if n >= 6 {
        for i in 0..n {
            let deleted: String = chars
                .iter()
                .enumerate()
                .filter(|(j, _)| *j != i)
                .map(|(_, c)| *c)
                .collect();
            push_unique(&mut out, deleted, word);
        }
    }
    out
}

fn synonym_variants(base: &str, synonyms: &[(String, Vec<String>)]) -> Vec<String> {
    let padded = format!(" {} ", base);
    let mut out: Vec<String> = Vec::new();
    for (key, alts) in synonyms {
        let term = format!(" {} ", key);
        if let Some(pos) = padded.find(term.as_str()) {
            for alt in alts {
                let replaced = format!(
                    "{}{}{}",
                    &padded[..pos],
                    format!(" {} ", alt),
                    &padded[pos + term.len()..]
                );
                let value = replaced.trim().to_string();
                if !out.contains(&value) {
                    out.push(value);
                }
            }
        }
    }
    out
}

fn query_alternatives(query: &str, synonyms: &[(String, Vec<String>)]) -> Vec<String> {
    let base = normalize(query);
    if base.is_empty() {
        return Vec::new();
    }
    let mut out = vec![base.clone()];
    for value in synonym_variants(&base, synonyms) {
        if !out.contains(&value) {
            out.push(value);
        }
    }
    out
}

fn query_terms(alternative: &str) -> Vec<String> {
    let all: Vec<String> = alternative.split_whitespace().map(String::from).collect();
    let content: Vec<String> = all
        .iter()
        .filter(|w| !STOPWORDS.contains(&w.as_str()))
        .cloned()
        .collect();
    if content.is_empty() {
        all
    } else {
        content
    }
}

fn collect(db: &Db, form: &str, scores: &mut [f64], touched: &mut Vec<usize>, seen: &mut BTreeSet<u32>) -> usize {
    let mut hits = 0;
    for (start, count) in db.term_ranges(form.as_bytes()) {
        for p in start..start + count {
            let value = db.posting(p);
            if !seen.insert(value) {
                continue;
            }
            hits += 1;
            let item = (value >> 3) as usize;
            let field = (value & 7) as usize;
            if scores[item] == 0.0 {
                touched.push(item);
            }
            scores[item] += FIELD_WEIGHTS[field];
        }
    }
    hits
}

fn match_term(db: &Db, term: &str, scores: &mut [f64], touched: &mut Vec<usize>) {
    let mut seen = BTreeSet::new();
    let mut hits = 0;
    for form in lemma_candidates(term) {
        hits += collect(db, &form, scores, touched, &mut seen);
    }
    if hits == 0 {
        for typo in typo_variants(term).iter().take(FUZZY_CAP) {
            for form in lemma_candidates(typo) {
                collect(db, &form, scores, touched, &mut seen);
            }
        }
    }
}

fn run_search(db: &Db, query: &str, limit: usize) -> Vec<(f64, usize)> {
    let mut scores = vec![0f64; db.items.len()];
    let mut touched: Vec<usize> = Vec::new();
    for alternative in query_alternatives(query, &db.synonyms) {
        for term in query_terms(&alternative) {
            match_term(db, &term, &mut scores, &mut touched);
        }
    }
    let mut ranked: Vec<(f64, usize)> = touched.iter().map(|&i| (scores[i], i)).collect();
    ranked.sort_by(|a, b| {
        b.0.partial_cmp(&a.0)
            .unwrap_or(Ordering::Equal)
            .then_with(|| db.item_id(a.1).cmp(db.item_id(b.1)))
    });
    ranked.truncate(limit);
    ranked
}

fn json_str(value: &str, out: &mut String) {
    out.push('"');
    for c in value.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
}

fn to_json(db: &Db, hits: &[(f64, usize)]) -> String {
    let mut out = String::from("[");
    for (n, &(score, k)) in hits.iter().enumerate() {
        if n > 0 {
            out.push(',');
        }
        let [id, title, summary, path] = db.item(k);
        out.push_str("{\"id\":");
        json_str(id, &mut out);
        out.push_str(",\"title\":");
        json_str(title, &mut out);
        out.push_str(",\"summary\":");
        json_str(summary, &mut out);
        out.push_str(",\"path\":");
        if path.is_empty() {
            out.push_str("null");
        } else {
            json_str(path, &mut out);
        }
        out.push_str(",\"score\":");
        out.push_str(&format!("{}", score));
        out.push('}');
    }
    out.push(']');
    out
}

thread_local! {
    static DB_CELL: RefCell<Option<Db>> = RefCell::new(None);
    static INPUT: RefCell<Vec<u8>> = RefCell::new(Vec::new());
    static OUTPUT: RefCell<Vec<u8>> = RefCell::new(Vec::new());
}

#[no_mangle]
pub extern "C" fn ss_input(len: u32) -> *mut u8 {
    INPUT.with(|buf| {
        let mut buf = buf.borrow_mut();
        buf.clear();
        buf.resize(len as usize, 0);
        buf.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn ss_db_load(len: u32) -> u32 {
    let mut bytes = INPUT.with(|buf| std::mem::take(&mut *buf.borrow_mut()));
    bytes.truncate(len as usize);
    match Db::open(bytes) {
        Ok(db) => {
            DB_CELL.with(|cell| *cell.borrow_mut() = Some(db));
            0
        }
        Err(_) => {
            DB_CELL.with(|cell| *cell.borrow_mut() = None);
            1
        }
    }
}

#[no_mangle]
pub extern "C" fn ss_search(len: u32, limit: u32) -> u32 {
    let query = INPUT.with(|buf| String::from_utf8_lossy(&buf.borrow()[..len as usize]).into_owned());
    let json = DB_CELL.with(|cell| match cell.borrow().as_ref() {
        Some(db) => to_json(db, &run_search(db, &query, limit as usize)),
        None => String::from("[]"),
    });
    OUTPUT.with(|out| {
        let mut out = out.borrow_mut();
        out.clear();
        out.extend_from_slice(json.as_bytes());
        out.len() as u32
    })
}

#[no_mangle]
pub extern "C" fn ss_output() -> *const u8 {
    OUTPUT.with(|out| out.borrow().as_ptr())
}
