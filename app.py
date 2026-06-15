import time
import re
import hashlib
import feedparser
import requests
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_TIMEOUT = 600  # 10 minutes cache
feed_cache = {
    "data": None,
    "last_fetched": 0
}

def parse_entry_content(content):
    """Parses the HTML content of a single day's release notes entry into sub-items."""
    # Split content by <h3> category headings
    parts = re.split(r'<h3>(.*?)</h3>', content)
    items = []
    
    if len(parts) > 1:
        # Check if there is text before the first <h3>
        first = parts[0].strip()
        if first:
            items.append({
                "type": "General",
                "html": first,
                "text": re.sub(r'<[^<]+?>', '', first).strip()
            })
        
        # Iterate over the pairs of category and text
        for i in range(1, len(parts), 2):
            category = parts[i].strip()
            html_content = parts[i+1].strip() if i+1 < len(parts) else ""
            
            # Extract plain text content for Twitter drafts
            text_content = re.sub(r'<[^<]+?>', '', html_content).strip()
            # Clean up whitespace
            text_content = re.sub(r'\s+', ' ', text_content)
            
            items.append({
                "type": category,
                "html": html_content,
                "text": text_content
            })
    else:
        # Fallback if no <h3> tags are found
        text_content = re.sub(r'<[^<]+?>', '', content).strip()
        text_content = re.sub(r'\s+', ' ', text_content)
        items.append({
            "type": "General",
            "html": content,
            "text": text_content
        })
        
    return items

def fetch_and_parse_feed(force_refresh=False):
    """Fetches the Atom feed from Google Cloud documentation, parses it, and caches the result."""
    now = time.time()
    
    # Return cached data if available and not expired (unless forced)
    if not force_refresh and feed_cache["data"] and (now - feed_cache["last_fetched"] < CACHE_TIMEOUT):
        return feed_cache["data"], False
    
    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
        response = requests.get(FEED_URL, headers=headers, timeout=10)
        response.raise_for_status()
        
        # Parse XML
        feed = feedparser.parse(response.text)
        
        parsed_entries = []
        for entry in feed.entries:
            content = entry.content[0].value if 'content' in entry else entry.description
            sub_items = parse_entry_content(content)
            
            entry_id = getattr(entry, 'id', entry.link)
            # Create a stable, short hash for the entry to use in frontend keys
            entry_hash = hashlib.md5(entry_id.encode('utf-8')).hexdigest()[:8]
            
            processed_items = []
            for idx, item in enumerate(sub_items):
                item_id = f"{entry_hash}-{idx}"
                processed_items.append({
                    "id": item_id,
                    "type": item["type"],
                    "html": item["html"],
                    "text": item["text"]
                })
                
            parsed_entries.append({
                "title": entry.title,  # Typically the date, e.g. "June 15, 2026"
                "link": entry.link,
                "updated": getattr(entry, 'updated', ''),
                "items": processed_items
            })
            
        feed_cache["data"] = parsed_entries
        feed_cache["last_fetched"] = now
        return parsed_entries, True
        
    except Exception as e:
        # Fallback to cache if request fails but we have old data
        if feed_cache["data"]:
            return feed_cache["data"], False
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force = request.args.get('force', 'false').lower() == 'true'
    try:
        notes, fetched = fetch_and_parse_feed(force_refresh=force)
        return jsonify({
            "status": "success",
            "fetched_at": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(feed_cache["last_fetched"])),
            "from_cache": not fetched,
            "notes": notes
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
