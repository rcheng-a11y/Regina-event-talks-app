document.addEventListener('DOMContentLoaded', () => {
    // Application State
    let releaseNotes = [];
    let selectedNoteIds = new Set();
    let activeCategories = new Set();
    let searchQuery = '';
    let availableCategories = {}; // map of category name -> count
    let currentTweetStyle = 'default';

    // DOM Elements
    const themeToggle = document.getElementById('theme-toggle');
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshSpinner = document.getElementById('refresh-spinner');
    const lastUpdated = document.getElementById('last-updated');
    const notesFeed = document.getElementById('notes-feed');
    const feedContent = document.getElementById('feed-content');
    const skeletonFeed = document.getElementById('skeleton-feed');
    const emptyState = document.getElementById('empty-state');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const retryBtn = document.getElementById('retry-btn');
    const searchInput = document.getElementById('search-input');
    const clearSearch = document.getElementById('clear-search');
    const categoryFiltersContainer = document.getElementById('category-filters-container');
    const statTotalDays = document.getElementById('stat-total-days');
    const statTotalNotes = document.getElementById('stat-total-notes');
    const selectAllBtn = document.getElementById('select-all-btn');
    const clearAllBtn = document.getElementById('clear-all-btn');
    const clearFiltersEmpty = document.getElementById('clear-filters-empty');
    
    // Floating Action Bar
    const floatingActionBar = document.getElementById('floating-action-bar');
    const selectionCount = document.getElementById('selection-count');
    const composeSelectedBtn = document.getElementById('compose-selected-btn');
    const clearSelectionBtn = document.getElementById('clear-selection-btn');

    // Tweet Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const charProgressCircle = document.getElementById('char-progress-circle');
    const copyTweetBtn = document.getElementById('copy-tweet-btn');
    const postTweetBtn = document.getElementById('post-tweet-btn');
    const templateChips = document.querySelectorAll('.template-chip');
    const sourceLinksContainer = document.getElementById('source-links-container');
    const activeFiltersBar = document.getElementById('active-filters-bar');
    const activeFiltersList = document.getElementById('active-filters-list');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');

    // SVG Circular Progress Settings
    const circleRadius = 10;
    const circleCircumference = 2 * Math.PI * circleRadius;
    charProgressCircle.style.strokeDasharray = `${circleCircumference} ${circleCircumference}`;
    charProgressCircle.style.strokeDashoffset = circleCircumference;

    // --- Initialize Theme ---
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);

    themeToggle.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
    });

    // --- Fetch Notes API ---
    async function loadReleaseNotes(force = false) {
        setLoadingState(true);
        try {
            const response = await fetch(`/api/notes?force=${force}`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            if (data.status === 'success') {
                releaseNotes = data.notes;
                lastUpdated.textContent = formatSyncTime(data.fetched_at);
                if (data.from_cache) {
                    document.querySelector('.status-dot').className = 'status-dot green';
                    document.querySelector('.status-text').textContent = 'Synced (Cached)';
                } else {
                    document.querySelector('.status-dot').className = 'status-dot green';
                    document.querySelector('.status-text').textContent = 'Synced';
                }
                
                // Clear selection on refresh
                selectedNoteIds.clear();
                updateFloatingBar();

                // Process categories
                extractCategories(releaseNotes);
                renderCategoryFilters();
                
                // Render content
                filterAndRenderFeed();
            } else {
                throw new Error(data.message || 'Failed to fetch notes');
            }
        } catch (error) {
            console.error('Fetch error:', error);
            showErrorState(error.message);
        } finally {
            setLoadingState(false);
        }
    }

    // --- States Management ---
    function setLoadingState(isLoading) {
        if (isLoading) {
            skeletonFeed.style.display = 'block';
            feedContent.style.display = 'none';
            emptyState.style.display = 'none';
            errorState.style.display = 'none';
            refreshSpinner.classList.add('spinning');
            refreshBtn.disabled = true;
            document.querySelector('.status-dot').className = 'status-dot spinning';
            document.querySelector('.status-text').textContent = 'Syncing...';
        } else {
            skeletonFeed.style.display = 'none';
            refreshSpinner.classList.remove('spinning');
            refreshBtn.disabled = false;
        }
    }

    function showErrorState(msg) {
        feedContent.style.display = 'none';
        emptyState.style.display = 'none';
        errorState.style.display = 'flex';
        errorMessage.textContent = msg;
        document.querySelector('.status-dot').className = 'status-dot';
        document.querySelector('.status-text').textContent = 'Connection Error';
    }

    function formatSyncTime(rawTimeStr) {
        // Raw time: YYYY-MM-DD HH:MM:SS
        try {
            const parts = rawTimeStr.split(' ');
            const timeParts = parts[1].split(':');
            return `Today at ${timeParts[0]}:${timeParts[1]}`;
        } catch(e) {
            return rawTimeStr;
        }
    }

    // --- Extract and Render Categories ---
    function extractCategories(notes) {
        availableCategories = {};
        notes.forEach(entry => {
            entry.items.forEach(item => {
                const cat = item.type || 'General';
                availableCategories[cat] = (availableCategories[cat] || 0) + 1;
            });
        });
    }

    function renderCategoryFilters() {
        categoryFiltersContainer.innerHTML = '';
        
        Object.entries(availableCategories).forEach(([category, count]) => {
            const isChecked = activeCategories.has(category);
            const label = document.createElement('label');
            label.className = 'category-checkbox-label';
            
            const badgeClass = getBadgeClass(category);
            
            label.innerHTML = `
                <input type="checkbox" value="${category}" ${isChecked ? 'checked' : ''}>
                <span>${category}</span>
                <span class="category-badge-pill ${badgeClass}">${count}</span>
            `;
            
            const checkbox = label.querySelector('input');
            checkbox.addEventListener('change', (e) => {
                if (e.target.checked) {
                    activeCategories.add(category);
                } else {
                    activeCategories.delete(category);
                }
                updateActiveFiltersBar();
                filterAndRenderFeed();
            });
            
            categoryFiltersContainer.appendChild(label);
        });
    }

    function getBadgeClass(category) {
        const cat = category.toLowerCase();
        if (cat.includes('feature')) return 'feature';
        if (cat.includes('change')) return 'change';
        if (cat.includes('deprecated') || cat.includes('deprecation')) return 'deprecated';
        if (cat.includes('fixed') || cat.includes('fix')) return 'fixed';
        return 'general';
    }

    // --- Filter and Render Feed ---
    function filterAndRenderFeed() {
        const filteredEntries = [];
        let totalRenderedNotes = 0;
        
        releaseNotes.forEach(entry => {
            const filteredItems = entry.items.filter(item => {
                // Category filter
                const matchesCategory = activeCategories.size === 0 || activeCategories.has(item.type);
                
                // Search filter (text matches in content or type)
                const textToSearch = `${item.type} ${item.text}`.toLowerCase();
                const matchesSearch = searchQuery === '' || textToSearch.includes(searchQuery);
                
                return matchesCategory && matchesSearch;
            });
            
            if (filteredItems.length > 0) {
                filteredEntries.push({
                    ...entry,
                    items: filteredItems
                });
                totalRenderedNotes += filteredItems.length;
            }
        });

        // Update Stats
        statTotalDays.textContent = filteredEntries.length;
        statTotalNotes.textContent = totalRenderedNotes;

        // Display
        if (totalRenderedNotes === 0) {
            feedContent.style.display = 'none';
            emptyState.style.display = 'flex';
        } else {
            emptyState.style.display = 'none';
            feedContent.style.display = 'block';
            renderFeed(filteredEntries);
        }

        // Adjust visibility of selection action buttons
        updateQuickActionButtonsVisibility(totalRenderedNotes);
    }

    function updateQuickActionButtonsVisibility(totalRendered) {
        if (totalRendered > 0) {
            selectAllBtn.style.display = 'inline-flex';
        } else {
            selectAllBtn.style.display = 'none';
        }
        
        // Show clear selection button if we actually have anything selected
        if (selectedNoteIds.size > 0) {
            clearAllBtn.style.display = 'inline-flex';
        } else {
            clearAllBtn.style.display = 'none';
        }
    }

    function renderFeed(entries) {
        feedContent.innerHTML = '';
        
        entries.forEach(entry => {
            const groupDiv = document.createElement('div');
            groupDiv.className = 'date-group';
            
            const header = document.createElement('div');
            header.className = 'date-header';
            header.innerHTML = `
                <h3>${entry.title}</h3>
                <div class="date-header-line"></div>
                <a href="${entry.link}" target="_blank" class="date-header-link" title="Open official release notes page">
                    Official Page <i class="fa-solid fa-arrow-up-right-from-square"></i>
                </a>
            `;
            
            groupDiv.appendChild(header);
            
            entry.items.forEach(item => {
                const card = document.createElement('div');
                card.className = `note-card ${selectedNoteIds.has(item.id) ? 'selected' : ''}`;
                card.dataset.id = item.id;
                
                const badgeClass = getBadgeClass(item.type);
                
                card.innerHTML = `
                    <div class="checkbox-container">
                        <label class="custom-checkbox">
                            <input type="checkbox" class="note-selector" data-id="${item.id}" ${selectedNoteIds.has(item.id) ? 'checked' : ''}>
                            <span class="checkmark"></span>
                        </label>
                    </div>
                    <div class="note-card-body">
                        <div class="note-meta">
                            <span class="note-badge ${badgeClass}">${item.type}</span>
                        </div>
                        <div class="note-content-html">${item.html}</div>
                    </div>
                    <div class="note-card-actions">
                        <button class="card-action-btn tweet-card-btn" title="Tweet this update">
                            <i class="fa-brands fa-x-twitter"></i>
                        </button>
                    </div>
                `;
                
                // Add event listeners inside the card
                const checkbox = card.querySelector('.note-selector');
                checkbox.addEventListener('change', (e) => {
                    toggleNoteSelection(item.id, e.target.checked);
                });
                
                // Allow card body clicking to select (except on links)
                card.addEventListener('click', (e) => {
                    if (e.target.tagName !== 'A' && e.target.tagName !== 'CODE' && !e.target.closest('a') && !e.target.closest('.checkbox-container') && !e.target.closest('.note-card-actions')) {
                        const newChecked = !checkbox.checked;
                        checkbox.checked = newChecked;
                        toggleNoteSelection(item.id, newChecked);
                    }
                });

                const tweetBtn = card.querySelector('.tweet-card-btn');
                tweetBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openComposerWithNotes([item]);
                });
                
                groupDiv.appendChild(card);
            });
            
            feedContent.appendChild(groupDiv);
        });
    }

    function toggleNoteSelection(id, isChecked) {
        if (isChecked) {
            selectedNoteIds.add(id);
        } else {
            selectedNoteIds.delete(id);
        }
        
        // Update styling of the card in the DOM
        const card = document.querySelector(`.note-card[data-id="${id}"]`);
        if (card) {
            if (isChecked) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        }
        
        // Update floating action bar
        updateFloatingBar();
        
        // Show/hide Quick Action "Clear Selection"
        updateQuickActionButtonsVisibility(1); // just call to re-evaluate
    }

    function updateFloatingBar() {
        const count = selectedNoteIds.size;
        selectionCount.textContent = count;
        
        if (count > 0) {
            floatingActionBar.classList.add('visible');
        } else {
            floatingActionBar.classList.remove('visible');
        }
    }

    // --- Active Filters Display ---
    function updateActiveFiltersBar() {
        activeFiltersList.innerHTML = '';
        
        if (activeCategories.size === 0 && searchQuery === '') {
            activeFiltersBar.style.display = 'none';
            return;
        }
        
        activeFiltersBar.style.display = 'flex';
        
        // Search filter pill
        if (searchQuery !== '') {
            const pill = document.createElement('div');
            pill.className = 'filter-badge';
            pill.innerHTML = `
                <span>Search: "${searchQuery}"</span>
                <button id="remove-search-filter"><i class="fa-solid fa-xmark"></i></button>
            `;
            pill.querySelector('button').addEventListener('click', () => {
                searchInput.value = '';
                searchQuery = '';
                clearSearch.style.display = 'none';
                updateActiveFiltersBar();
                filterAndRenderFeed();
            });
            activeFiltersList.appendChild(pill);
        }
        
        // Category filters pills
        activeCategories.forEach(cat => {
            const pill = document.createElement('div');
            pill.className = 'filter-badge';
            pill.innerHTML = `
                <span>${cat}</span>
                <button><i class="fa-solid fa-xmark"></i></button>
            `;
            pill.querySelector('button').addEventListener('click', () => {
                activeCategories.delete(cat);
                // uncheck in sidebar
                const checkbox = categoryFiltersContainer.querySelector(`input[value="${cat}"]`);
                if (checkbox) checkbox.checked = false;
                
                updateActiveFiltersBar();
                filterAndRenderFeed();
            });
            activeFiltersList.appendChild(pill);
        });
    }

    // --- Search Logic ---
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        const val = e.target.value.trim().toLowerCase();
        
        if (val) {
            clearSearch.style.display = 'block';
        } else {
            clearSearch.style.display = 'none';
        }

        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            searchQuery = val;
            updateActiveFiltersBar();
            filterAndRenderFeed();
        }, 300);
    });

    clearSearch.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearch.style.display = 'none';
        updateActiveFiltersBar();
        filterAndRenderFeed();
    });

    // --- Refresh Action ---
    refreshBtn.addEventListener('click', () => loadReleaseNotes(true));
    retryBtn.addEventListener('click', () => loadReleaseNotes(true));

    // --- Selection Quick Actions ---
    selectAllBtn.addEventListener('click', () => {
        // Select all notes currently matching active filters
        const visibleCards = feedContent.querySelectorAll('.note-card');
        visibleCards.forEach(card => {
            const id = card.dataset.id;
            const checkbox = card.querySelector('.note-selector');
            if (checkbox && !checkbox.checked) {
                checkbox.checked = true;
                toggleNoteSelection(id, true);
            }
        });
    });

    clearAllBtn.addEventListener('click', () => {
        clearAllSelections();
    });

    clearSelectionBtn.addEventListener('click', () => {
        clearAllSelections();
    });

    function clearAllSelections() {
        selectedNoteIds.clear();
        const checkboxes = feedContent.querySelectorAll('.note-selector');
        checkboxes.forEach(cb => cb.checked = false);
        const cards = feedContent.querySelectorAll('.note-card');
        cards.forEach(c => c.classList.remove('selected'));
        updateFloatingBar();
        updateQuickActionButtonsVisibility(1);
    }

    resetFiltersBtn.addEventListener('click', () => resetAllFilters());
    clearFiltersEmpty.addEventListener('click', () => resetAllFilters());

    function resetAllFilters() {
        activeCategories.clear();
        searchQuery = '';
        searchInput.value = '';
        clearSearch.style.display = 'none';
        
        // Uncheck all category check boxes
        const checkboxes = categoryFiltersContainer.querySelectorAll('input');
        checkboxes.forEach(cb => cb.checked = false);
        
        updateActiveFiltersBar();
        filterAndRenderFeed();
    }

    // --- Tweet Composer Logic ---
    
    // Find note objects by their IDs
    function getSelectedNotesObjects(idsSet) {
        const objects = [];
        releaseNotes.forEach(entry => {
            entry.items.forEach(item => {
                if (idsSet.has(item.id)) {
                    // Attach entry date and link details for formatting
                    objects.push({
                        ...item,
                        date: entry.title,
                        link: entry.link
                    });
                }
            });
        });
        return objects;
    }

    let notesToCompose = [];

    function openComposerWithNotes(notes) {
        notesToCompose = notes;
        
        // Reset style templates to default active
        templateChips.forEach(chip => {
            if (chip.dataset.style === 'default') {
                chip.classList.add('active');
            } else {
                chip.classList.remove('active');
            }
        });
        currentTweetStyle = 'default';
        
        // Render source links list in modal
        sourceLinksContainer.innerHTML = '';
        const uniqueLinks = [...new Set(notes.map(n => n.link || 'https://docs.cloud.google.com/bigquery/docs/release-notes'))];
        uniqueLinks.forEach(link => {
            const a = document.createElement('a');
            a.className = 'source-link-item';
            a.href = link;
            a.target = '_blank';
            a.innerHTML = `<i class="fa-solid fa-up-right-from-square"></i> ${link}`;
            sourceLinksContainer.appendChild(a);
        });

        generateTweetText();
        
        // Open modal
        tweetModal.classList.add('visible');
    }

    composeSelectedBtn.addEventListener('click', () => {
        const notes = getSelectedNotesObjects(selectedNoteIds);
        if (notes.length > 0) {
            openComposerWithNotes(notes);
        }
    });

    // Close Modal Events
    closeModalBtn.addEventListener('click', () => tweetModal.classList.remove('visible'));
    
    // Close modal on clicking outside dialog
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            tweetModal.classList.remove('visible');
        }
    });

    // Handle template chip select
    templateChips.forEach(chip => {
        chip.addEventListener('click', (e) => {
            templateChips.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            currentTweetStyle = chip.dataset.style;
            generateTweetText();
        });
    });

    // Generate Tweet content according to style templates
    function generateTweetText() {
        if (notesToCompose.length === 0) return;

        let tweet = '';
        const mainLink = notesToCompose[0].link || 'https://docs.cloud.google.com/bigquery/docs/release-notes';
        
        // Helper to trim text to fit and avoid overflows
        const cleanText = (txt) => {
            // Replace references to standard characters if any
            return txt.length > 180 ? txt.substring(0, 177) + '...' : txt;
        };

        if (notesToCompose.length === 1) {
            const note = notesToCompose[0];
            const text = note.text;
            
            switch (currentTweetStyle) {
                case 'professional':
                    tweet = `Google Cloud released a BigQuery update (${note.type}):\n\n"${cleanText(text)}"\n\nRef: ${mainLink} #BigQuery #GoogleCloud`;
                    break;
                case 'excited':
                    tweet = `🚀 New in #BigQuery! [${note.type}]\n\n"${cleanText(text)}"\n\nCheck it out here: ${mainLink} #GoogleCloud #DataAnalytics`;
                    break;
                case 'short':
                    tweet = `${note.type}: ${text.substring(0, 160)}${text.length > 160 ? '...' : ''} ${mainLink} #BigQuery`;
                    break;
                case 'default':
                default:
                    tweet = `New #BigQuery update: ${cleanText(text)}\n\nDetails: ${mainLink}`;
                    break;
            }
        } else {
            // Combined multiple notes
            const count = notesToCompose.length;
            
            switch (currentTweetStyle) {
                case 'professional':
                    tweet = `Google Cloud has released ${count} new updates for BigQuery:\n`;
                    notesToCompose.forEach((n, idx) => {
                        const bulletText = n.text.length > 60 ? n.text.substring(0, 57) + '...' : n.text;
                        tweet += `\n${idx + 1}. [${n.type}] ${bulletText}`;
                    });
                    tweet += `\n\nOfficial notes: ${mainLink} #BigQuery`;
                    break;
                case 'excited':
                    tweet = `🚀 ${count} hot updates for #BigQuery are here!\n`;
                    notesToCompose.forEach(n => {
                        const bulletText = n.text.length > 55 ? n.text.substring(0, 52) + '...' : n.text;
                        tweet += `\n⚡ [${n.type}] ${bulletText}`;
                    });
                    tweet += `\n\nRead details: ${mainLink} #GoogleCloud`;
                    break;
                case 'short':
                    tweet = `Latest #BigQuery changes:\n`;
                    notesToCompose.forEach(n => {
                        const bulletText = n.text.length > 50 ? n.text.substring(0, 47) + '...' : n.text;
                        tweet += `\n- ${bulletText}`;
                    });
                    tweet += `\n${mainLink}`;
                    break;
                case 'default':
                default:
                    tweet = `Recent #BigQuery release notes summary (${count} items):\n`;
                    notesToCompose.forEach(n => {
                        const bulletText = n.text.length > 65 ? n.text.substring(0, 62) + '...' : n.text;
                        tweet += `\n• ${bulletText}`;
                    });
                    tweet += `\n\nDetails: ${mainLink}`;
                    break;
            }
        }

        tweetTextarea.value = tweet;
        updateCharCounter();
    }

    // Monitor characters count
    tweetTextarea.addEventListener('input', updateCharCounter);

    function updateCharCounter() {
        const count = tweetTextarea.value.length;
        charCounter.textContent = `${count} / 280`;

        // Circular progress indicator
        const percentage = Math.min((count / 280) * 100, 100);
        const offset = circleCircumference - (percentage / 100) * circleCircumference;
        charProgressCircle.style.strokeDashoffset = offset;

        // Styles based on count
        if (count > 280) {
            charCounter.className = 'char-count-status error';
            charProgressCircle.style.stroke = '#ef4444'; // Red
            postTweetBtn.disabled = true;
            postTweetBtn.style.opacity = 0.5;
            postTweetBtn.style.cursor = 'not-allowed';
        } else if (count > 250) {
            charCounter.className = 'char-count-status warning';
            charProgressCircle.style.stroke = '#f59e0b'; // Amber
            postTweetBtn.disabled = false;
            postTweetBtn.style.opacity = 1;
            postTweetBtn.style.cursor = 'pointer';
        } else {
            charCounter.className = 'char-count-status';
            charProgressCircle.style.stroke = 'var(--accent-color)'; // Default Blue
            postTweetBtn.disabled = false;
            postTweetBtn.style.opacity = 1;
            postTweetBtn.style.cursor = 'pointer';
        }
    }

    // Copy Tweet Draft Action
    copyTweetBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(tweetTextarea.value);
            
            // Temporary UI feedback
            const originalHTML = copyTweetBtn.innerHTML;
            copyTweetBtn.innerHTML = `<i class="fa-solid fa-check"></i> Copied!`;
            copyTweetBtn.disabled = true;
            
            setTimeout(() => {
                copyTweetBtn.innerHTML = originalHTML;
                copyTweetBtn.disabled = false;
            }, 2000);
        } catch (err) {
            console.error('Failed to copy text: ', err);
        }
    });

    // Post to Twitter (X) intent action
    postTweetBtn.addEventListener('click', () => {
        const tweetText = tweetTextarea.value;
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
    });

    // --- Load Feed Initially ---
    loadReleaseNotes();
});
