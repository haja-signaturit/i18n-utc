let uploadedFiles = {};
let frenchData = null;
let referenceData = null;
let referenceLang = null;
let comparisons = {};
let activeFilters = { missing: true, duplicates: true, extra: false }; // Global filters for all languages

const fileInput = document.getElementById('fileInput');
const fileList = document.getElementById('fileList');
const refLangSelect = document.getElementById('refLangSelect');
const compareBtn = document.getElementById('compareBtn');
const downloadBtn = document.getElementById('downloadBtn');
const resetBtn = document.getElementById('resetBtn');
const results = document.getElementById('results');

// Handle file selection
fileInput.addEventListener('change', handleFiles);

// Handle reference language change
refLangSelect.addEventListener('change', (e) => {
    const selectedFile = e.target.value;
    if (selectedFile && uploadedFiles[selectedFile]) {
        referenceData = uploadedFiles[selectedFile];
        referenceLang = selectedFile;
        results.innerHTML = ''; // Clear previous results
        updateCompareButton();
    }
});

// Handle drag and drop
const dropZone = fileInput.parentElement;
dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('border-blue-500');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('border-blue-500');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('border-blue-500');
    const files = e.dataTransfer.files;
    handleFiles({ target: { files } });
});

function handleFiles(e) {
    const files = Array.from(e.target.files);
    
    files.forEach(file => {
        if (file.type === 'application/json' || file.name.endsWith('.json')) {
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const data = JSON.parse(event.target.result);
                    const fileName = file.name;
                    uploadedFiles[fileName] = data;
                    
                    // Check if this is the French file
                    if (fileName.includes('fr_FR') || fileName.includes('fr-FR')) {
                        frenchData = data;
                        // Set as reference by default if no reference is set
                        if (!referenceData) {
                            referenceData = data;
                            referenceLang = fileName;
                        }
                    }
                    
                    updateFileList();
                    updateCompareButton();
                } catch (error) {
                    console.error(`Erreur lors de la lecture de ${file.name}:`, error);
                    alert(`Erreur: ${file.name} n'est pas un fichier JSON valide`);
                }
            };
            reader.readAsText(file);
        }
    });
}

function updateFileList() {
    const fileNames = Object.keys(uploadedFiles);
    
    if (fileNames.length === 0) {
        fileList.innerHTML = '';
        refLangSelect.disabled = true;
        refLangSelect.innerHTML = '<option value="">Sélectionnez...</option>';
        return;
    }
    
    // Update reference language selector
    refLangSelect.disabled = false;
    refLangSelect.innerHTML = fileNames.map(name => {
        const selected = name === referenceLang ? 'selected' : '';
        const langCode = extractLangCode(name);
        return `<option value="${name}" ${selected}>${langCode}</option>`;
    }).join('');
    
    fileList.innerHTML = `
        <div class="file-list-bg rounded-lg p-4">
            <h3 class="font-medium mb-2" style="font-family: var(--font_01);">Fichiers chargés (${fileNames.length})</h3>
            <ul class="space-y-1">
                ${fileNames.map(name => {
                    const keyCount = Object.keys(uploadedFiles[name]).length;
                    const isReference = name === referenceLang;
                    return `
                    <li class="flex items-center justify-between text-sm">
                        <span class="flex items-center gap-2" style="color: var(--color_fiord_approx);">
                            <span class="inline-block w-2 h-2 rounded-full" style="background-color: var(--success_bold_color);"></span>
                            ${name}
                            ${isReference ? '<span class="badge-primary text-xs px-2 py-0.5 rounded">Référence</span>' : ''}
                            <span class="text-xs px-2 py-0.5 rounded" style="background-color: var(--color_border_grey); color: var(--color_fiord_approx);">${keyCount} clés</span>
                        </span>
                        <button onclick="removeFile('${name}')" style="color: var(--danger_bold_color);" class="hover:opacity-70">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                            </svg>
                        </button>
                    </li>
                `}).join('')}
            </ul>
        </div>
    `;
}

function removeFile(fileName) {
    delete uploadedFiles[fileName];
    if (fileName.includes('fr_FR') || fileName.includes('fr-FR')) {
        frenchData = null;
    }
    if (fileName === referenceLang) {
        referenceData = null;
        referenceLang = null;
        // Try to set FR as reference if available
        const frFile = Object.keys(uploadedFiles).find(name => name.includes('fr_FR') || name.includes('fr-FR'));
        if (frFile) {
            referenceData = uploadedFiles[frFile];
            referenceLang = frFile;
        } else if (Object.keys(uploadedFiles).length > 0) {
            // Otherwise use the first available file
            const firstFile = Object.keys(uploadedFiles)[0];
            referenceData = uploadedFiles[firstFile];
            referenceLang = firstFile;
        }
    }
    updateFileList();
    updateCompareButton();
}

function updateCompareButton() {
    const hasFiles = Object.keys(uploadedFiles).length > 0;
    const hasReference = referenceData !== null;
    compareBtn.disabled = !hasFiles || !hasReference || Object.keys(uploadedFiles).length < 2;
    resetBtn.disabled = !hasFiles;
    downloadBtn.disabled = true;
    
    if (hasFiles && !hasReference) {
        compareBtn.textContent = '⚠️ Langue de référence manquante';
    } else if (hasFiles && Object.keys(uploadedFiles).length < 2) {
        compareBtn.textContent = '⚠️ Ajoutez au moins 2 fichiers';
    } else {
        compareBtn.textContent = 'Comparer les fichiers';
    }
}

compareBtn.addEventListener('click', compareFiles);
downloadBtn.addEventListener('click', downloadZip);
resetBtn.addEventListener('click', resetAll);

function compareFiles() {
    if (!referenceData) {
        alert('La langue de référence est manquante!');
        return;
    }
    
    results.innerHTML = '';
    comparisons = {};
    const referenceKeys = Object.keys(referenceData);
    
    // Add expand/collapse all button
    const controlBar = document.createElement('div');
    controlBar.className = 'flex justify-between items-center mb-4';
    const refLangCode = extractLangCode(referenceLang);
    controlBar.innerHTML = `
        <div class="text-sm">
            <span class="font-medium" style="font-family: var(--font_01);">Comparaison par rapport à:</span>
            <span class="badge-primary ml-2 px-2 py-1 rounded">${refLangCode}</span>
        </div>
        <button 
            id="toggleAllBtn"
            onclick="toggleAllSections()"
            class="text-sm px-4 py-2 rounded transition-colors"
            style="background-color: var(--color_border_grey); color: var(--color_fiord_approx);"
            onmouseover="this.style.backgroundColor='var(--color_blue_active)'"
            onmouseout="this.style.backgroundColor='var(--color_border_grey)'"
        >
            📂 Déplier tout
        </button>
    `;
    results.appendChild(controlBar);
    
    Object.entries(uploadedFiles).forEach(([fileName, data]) => {
        // Skip the reference file itself
        if (fileName === referenceLang) {
            return;
        }
        
        const comparison = compareWithReference(referenceData, data);
        comparisons[fileName] = comparison;
        displayResults(fileName, comparison);
    });
    
    // Add global filter controls
    addGlobalFilterControls();
    
    // Update badge states to match initial filter states
    updateBadgeStates();
    
    // Apply initial filters
    applyGlobalFilters();
    
    downloadBtn.disabled = Object.keys(comparisons).length === 0;
}

function compareWithReference(referenceData, targetData) {
    const referenceKeys = Object.keys(referenceData);
    const targetKeys = Object.keys(targetData);
    
    const missing = {};
    const duplicates = {};
    const extra = {};
    
    // Find missing keys
    referenceKeys.forEach(key => {
        if (!(key in targetData)) {
            missing[key] = referenceData[key];
        } else if (targetData[key] === referenceData[key]) {
            // Find duplicates (same value as reference)
            duplicates[key] = referenceData[key];
        }
    });
    
    // Find extra keys (present in target but not in reference)
    targetKeys.forEach(key => {
        if (!(key in referenceData)) {
            extra[key] = targetData[key];
        }
    });
    
    return { missing, duplicates, extra };
}

function displayResults(fileName, comparison) {
    const { missing, duplicates, extra } = comparison;
    const missingCount = Object.keys(missing).length;
    const duplicatesCount = Object.keys(duplicates).length;
    const extraCount = Object.keys(extra).length;
    
    const langCode = extractLangCode(fileName);
    
    // Combine missing and duplicates in one object
    const combined = { ...missing, ...duplicates };
    const totalCount = missingCount + duplicatesCount;
    
    // Create highlighted JSON for combined section
    const highlightedCombined = createHighlightedJSON(missing, duplicates, {}, langCode);
    const highlightedExtra = Object.keys(extra).length > 0 ? createHighlightedJSON({}, {}, extra, langCode) : '';
    
    const resultCard = document.createElement('div');
    resultCard.className = 'card rounded-lg p-6';
    
    resultCard.innerHTML = `
        <div class="flex items-center justify-between mb-4 cursor-pointer hover:bg-gray-50 p-2 rounded transition-colors" onclick="toggleCollapse('${langCode}')">
            <div class="flex items-center gap-3">
                <svg id="chevron-${langCode}" class="w-5 h-5 transition-transform rotate-[-90deg]" fill="none" stroke="currentColor" viewBox="0 0 24 24" style="color: var(--grey);">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                </svg>
                <div>
                    <h2 class="text-xl">${langCode}</h2>
                    <p class="text-sm" style="color: var(--grey);">${fileName}</p>
                </div>
            </div>
            <div class="flex gap-4 text-sm" id="badges-${langCode}">
                <span id="badge-missing-${langCode}" class="badge-danger px-3 py-1 rounded-full">
                    ${missingCount} manquante${missingCount > 1 ? 's' : ''}
                </span>
                <span id="badge-duplicates-${langCode}" class="badge-warning px-3 py-1 rounded-full">
                    ${duplicatesCount} dupliqué${duplicatesCount > 1 ? 's' : ''}
                </span>
                <span id="badge-extra-${langCode}" class="badge-info px-3 py-1 rounded-full" style="border: 2px solid var(--grey); opacity: 0.4;">
                    ${extraCount} en plus
                </span>
            </div>
        </div>
        
        <div id="content-${langCode}" class="space-y-4 hidden">
            ${totalCount > 0 ? `
                <div id="section-combined-${langCode}">
                    <div class="flex items-center justify-between mb-2">
                        <h3 class="font-semibold" style="font-family: var(--font_01);">Clés manquantes et dupliquées</h3>
                        <button 
                            onclick="copyToClipboard('combined-${langCode}', this)"
                            class="text-xs px-3 py-1 rounded transition-colors"
                            style="background-color: var(--color_border_grey); color: var(--color_fiord_approx);"
                            onmouseover="this.style.backgroundColor='var(--color_blue_active)'"
                            onmouseout="this.style.backgroundColor='var(--color_border_grey)'"
                        >
                            📋 Copier
                        </button>
                    </div>
                    <div class="mb-2 text-xs flex gap-3">
                        <span class="flex items-center gap-1">
                            <span class="inline-block w-3 h-3 rounded" style="background-color: var(--danger_color);"></span>
                            <span>Manquantes</span>
                        </span>
                        <span class="flex items-center gap-1">
                            <span class="inline-block w-3 h-3 rounded" style="background-color: var(--warning_color);"></span>
                            <span>Dupliquées</span>
                        </span>
                    </div>
                    <pre id="combined-${langCode}" class="p-4 rounded-lg overflow-x-auto text-sm" style="display: none;"><code>${JSON.stringify(combined, null, 2)}</code></pre>
                    <div id="combined-display-${langCode}" class="p-4 rounded-lg overflow-x-auto text-sm" style="font-family: var(--font_3); background-color: var(--color_bold_gray); border: 1px solid var(--color_border_grey);">${highlightedCombined}</div>
                </div>
            ` : '<p class="text-sm" style="color: var(--success_bold_color);">✓ Aucune clé manquante ou dupliquée</p>'}
            
            ${extraCount > 0 ? `
                <div id="section-extra-${langCode}">
                    <div class="flex items-center justify-between mb-2">
                        <h3 class="font-semibold" style="font-family: var(--font_01); color: var(--info_bold_color);">Clés supplémentaires (absentes de la référence)</h3>
                        <button 
                            onclick="copyToClipboard('extra-${langCode}', this)"
                            class="text-xs px-3 py-1 rounded transition-colors"
                            style="background-color: var(--color_border_grey); color: var(--color_fiord_approx);"
                            onmouseover="this.style.backgroundColor='var(--color_blue_active)'"
                            onmouseout="this.style.backgroundColor='var(--color_border_grey)'"
                        >
                            📋 Copier
                        </button>
                    </div>
                    <pre id="extra-${langCode}" class="p-4 rounded-lg overflow-x-auto text-sm" style="display: none;"><code>${JSON.stringify(extra, null, 2)}</code></pre>
                    <div id="extra-display-${langCode}" class="p-4 rounded-lg overflow-x-auto text-sm" style="font-family: var(--font_3); background-color: var(--color_bold_gray); border: 1px solid var(--color_border_grey);">${highlightedExtra}</div>
                </div>
            ` : ''}
        </div>
    `;
    
    results.appendChild(resultCard);
}

function createHighlightedJSON(missing = {}, duplicates = {}, extra = {}, langCode = '') {
    const lines = ['<div style="white-space: pre;">{'];
    
    const allKeys = [
        ...Object.keys(missing).map(key => ({ key, type: 'missing' })),
        ...Object.keys(duplicates).map(key => ({ key, type: 'duplicate' })),
        ...Object.keys(extra).map(key => ({ key, type: 'extra' }))
    ];
    
    allKeys.forEach((item, index) => {
        const { key, type } = item;
        let value;
        let bgColor;
        let dataType;
        
        if (type === 'missing') {
            value = missing[key];
            bgColor = 'var(--danger_color)';
            dataType = 'missing';
        } else if (type === 'duplicate') {
            value = duplicates[key];
            bgColor = 'var(--warning_color)';
            dataType = 'duplicate';
        } else {
            value = extra[key];
            bgColor = 'var(--info_color)';
            dataType = 'extra';
        }
        
        const escapedValue = JSON.stringify(value);
        const comma = index < allKeys.length - 1 ? ',' : '';
        
        lines.push(`<div data-type="${dataType}" data-line="true" style="display: block;"><span style="background-color: ${bgColor}; padding: 2px 4px; border-radius: 3px; display: inline-block; margin: 1px 0; white-space: pre-wrap;">  "${escapeHtml(key)}": ${escapeHtml(escapedValue)}${comma}</span></div>`);
    });
    
    lines.push('}</div>');
    return lines.join('');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function extractLangCode(fileName) {
    const match = fileName.match(/lang-([a-z]{2}_[A-Z]{2})/i);
    return match ? match[1] : fileName.replace('.json', '');
}

function getFilteredData(langCode, section) {
    const comparison = comparisons[Object.keys(comparisons).find(key => extractLangCode(key) === langCode)];
    if (!comparison) return {};
    
    const { missing, duplicates, extra } = comparison;
    const filtered = {};
    
    if (section === 'combined') {
        if (activeFilters.missing) {
            Object.assign(filtered, missing);
        }
        if (activeFilters.duplicates) {
            Object.assign(filtered, duplicates);
        }
    } else if (section === 'extra') {
        if (activeFilters.extra) {
            Object.assign(filtered, extra);
        }
    }
    
    return filtered;
}

function copyToClipboard(elementId, button) {
    const langCode = elementId.replace('combined-', '').replace('extra-', '');
    const section = elementId.startsWith('combined-') ? 'combined' : 'extra';
    
    const filteredData = getFilteredData(langCode, section);
    const text = JSON.stringify(filteredData, null, 2);
    
    // Function to show success feedback
    const showSuccess = () => {
        const originalText = button.textContent;
        button.textContent = '✓ Copié!';
        button.style.backgroundColor = 'var(--success_color)';
        button.style.color = 'var(--success_bold_color)';
        
        setTimeout(() => {
            button.textContent = originalText;
            button.style.backgroundColor = 'var(--color_border_grey)';
            button.style.color = 'var(--color_fiord_approx)';
        }, 2000);
    };
    
    // Try modern clipboard API first
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
            showSuccess();
        }).catch(err => {
            console.error('Erreur lors de la copie:', err);
            fallbackCopyToClipboard(text, showSuccess);
        });
    } else {
        // Fallback for browsers without clipboard API
        fallbackCopyToClipboard(text, showSuccess);
    }
}

function fallbackCopyToClipboard(text, onSuccess) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    
    try {
        const successful = document.execCommand('copy');
        if (successful) {
            onSuccess();
        } else {
            alert('Erreur lors de la copie dans le presse-papier');
        }
    } catch (err) {
        console.error('Erreur lors de la copie:', err);
        alert('Erreur lors de la copie dans le presse-papier');
    }
    
    document.body.removeChild(textarea);
}

function resetAll() {
    uploadedFiles = {};
    frenchData = null;
    referenceData = null;
    referenceLang = null;
    comparisons = {};
    fileInput.value = '';
    fileList.innerHTML = '';
    results.innerHTML = '';
    refLangSelect.innerHTML = '<option value="">Sélectionnez...</option>';
    refLangSelect.disabled = true;
    updateCompareButton();
}

async function downloadZip() {
    if (Object.keys(comparisons).length === 0) {
        alert('Aucune comparaison à télécharger. Veuillez d\'abord comparer les fichiers.');
        return;
    }
    
    const zip = new JSZip();
    
    Object.entries(comparisons).forEach(([fileName, comparison]) => {
        const langCode = extractLangCode(fileName);
        const { missing, duplicates, extra } = comparison;
        
        // Add filtered combined data (missing + duplicates)
        const combined = {};
        if (activeFilters.missing) {
            Object.assign(combined, missing);
        }
        if (activeFilters.duplicates) {
            Object.assign(combined, duplicates);
        }
        
        if (Object.keys(combined).length > 0) {
            const jsonContent = JSON.stringify(combined, null, 2);
            zip.file(`missing_${langCode}.json`, jsonContent);
        }
        
        // Add filtered extra data if filter is active
        if (activeFilters.extra && Object.keys(extra).length > 0) {
            const jsonContent = JSON.stringify(extra, null, 2);
            zip.file(`extra_${langCode}.json`, jsonContent);
        }
    });
    
    try {
        const content = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(content);
        const a = document.createElement('a');
        a.href = url;
        a.download = `i18n-filtered-keys-${new Date().toISOString().split('T')[0]}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error('Erreur lors de la création du ZIP:', error);
        alert('Erreur lors de la création du fichier ZIP');
    }
}

function toggleCollapse(langCode) {
    const content = document.getElementById(`content-${langCode}`);
    const chevron = document.getElementById(`chevron-${langCode}`);
    
    if (content.classList.contains('hidden')) {
        content.classList.remove('hidden');
        chevron.classList.remove('rotate-[-90deg]');
    } else {
        content.classList.add('hidden');
        chevron.classList.add('rotate-[-90deg]');
    }
}

function toggleAllSections() {
    const allContents = document.querySelectorAll('[id^="content-"]');
    const allChevrons = document.querySelectorAll('[id^="chevron-"]');
    const toggleBtn = document.getElementById('toggleAllBtn');
    
    // Check if all sections are collapsed
    const allCollapsed = Array.from(allContents).every(content => content.classList.contains('hidden'));
    
    if (allCollapsed) {
        // Expand all
        allContents.forEach(content => content.classList.remove('hidden'));
        allChevrons.forEach(chevron => chevron.classList.remove('rotate-[-90deg]'));
        toggleBtn.textContent = '📁 Replier tout';
    } else {
        // Collapse all
        allContents.forEach(content => content.classList.add('hidden'));
        allChevrons.forEach(chevron => chevron.classList.add('rotate-[-90deg]'));
        toggleBtn.textContent = '📂 Déplier tout';
    }
}

function addGlobalFilterControls() {
    const controlBar = document.querySelector('#results > div:first-child');
    if (!controlBar) return;
    
    const filterControls = document.createElement('div');
    filterControls.className = 'flex gap-3 items-center';
    filterControls.innerHTML = `
        <span class="text-sm font-medium" style="font-family: var(--font_01);">Filtrer:</span>
        <button 
            onclick="toggleGlobalFilter('missing')"
            id="global-filter-missing"
            class="badge-danger px-3 py-1 rounded-full cursor-pointer hover:opacity-80 transition-all"
            style="border: 2px solid transparent;"
        >
            Manquantes
        </button>
        <button 
            onclick="toggleGlobalFilter('duplicates')"
            id="global-filter-duplicates"
            class="badge-warning px-3 py-1 rounded-full cursor-pointer hover:opacity-80 transition-all"
            style="border: 2px solid transparent;"
        >
            Dupliquées
        </button>
        <button 
            onclick="toggleGlobalFilter('extra')"
            id="global-filter-extra"
            class="badge-info px-3 py-1 rounded-full cursor-pointer hover:opacity-80 transition-all"
            style="border: 2px solid var(--grey); opacity: 0.4;"
        >
            En plus
        </button>
    `;
    
    const rightSection = controlBar.querySelector('button');
    if (rightSection) {
        rightSection.parentElement.insertBefore(filterControls, rightSection);
    }
}

function toggleGlobalFilter(filterType) {
    // Toggle the filter state
    activeFilters[filterType] = !activeFilters[filterType];
    
    // Update button visual state
    const button = document.getElementById(`global-filter-${filterType}`);
    if (activeFilters[filterType]) {
        button.style.borderColor = 'transparent';
        button.style.opacity = '1';
    } else {
        button.style.borderColor = 'var(--grey)';
        button.style.opacity = '0.4';
    }
    
    // Update all badge visual states
    updateBadgeStates();
    
    // Apply filters to all languages
    applyGlobalFilters();
}

function updateBadgeStates() {
    // Update all badges in section headers to reflect filter states
    const allBadges = {
        missing: document.querySelectorAll('[id^="badge-missing-"]'),
        duplicates: document.querySelectorAll('[id^="badge-duplicates-"]'),
        extra: document.querySelectorAll('[id^="badge-extra-"]')
    };
    
    Object.entries(allBadges).forEach(([filterType, badges]) => {
        badges.forEach(badge => {
            if (activeFilters[filterType]) {
                badge.style.display = '';
                badge.style.borderColor = 'transparent';
                badge.style.opacity = '1';
            } else {
                badge.style.display = 'none';
            }
        });
    });
}

function applyGlobalFilters() {
    // Apply filters to all language sections
    const allCombinedDisplays = document.querySelectorAll('[id^="combined-display-"]');
    const allExtraDisplays = document.querySelectorAll('[id^="extra-display-"]');
    
    // Determine if combined section should be shown
    const showCombinedSection = activeFilters.missing || activeFilters.duplicates;
    
    // Filter combined sections (missing and duplicates)
    allCombinedDisplays.forEach(combinedDisplay => {
        const langCode = combinedDisplay.id.replace('combined-display-', '');
        const sectionCombined = document.getElementById(`section-combined-${langCode}`);
        
        if (!showCombinedSection) {
            // Hide entire section if both filters are off
            if (sectionCombined) {
                sectionCombined.style.display = 'none';
            }
            return;
        }
        
        // Show section
        if (sectionCombined) {
            sectionCombined.style.display = 'block';
        }
        
        const allLines = combinedDisplay.querySelectorAll('[data-line]');
        const visibleLines = [];
        
        allLines.forEach(line => {
            const type = line.getAttribute('data-type');
            if ((type === 'missing' && activeFilters.missing) ||
                (type === 'duplicate' && activeFilters.duplicates)) {
                line.style.display = 'block';
                visibleLines.push(line);
            } else {
                line.style.display = 'none';
            }
        });
        
        // Update commas: remove from last visible item, ensure others have commas
        visibleLines.forEach((line, index) => {
            const span = line.querySelector('span');
            if (span) {
                const content = span.textContent.trim();
                const hasComma = content.endsWith(',');
                const isLast = index === visibleLines.length - 1;
                
                if (isLast && hasComma) {
                    // Remove comma from last item
                    span.textContent = content.slice(0, -1);
                } else if (!isLast && !hasComma) {
                    // Add comma to non-last items
                    span.textContent = content + ',';
                }
            }
        });
    });
    
    // Filter extra sections
    allExtraDisplays.forEach(extraDisplay => {
        const langCode = extraDisplay.id.replace('extra-display-', '');
        const sectionExtra = document.getElementById(`section-extra-${langCode}`);
        
        if (!activeFilters.extra) {
            // Hide entire section if filter is off
            if (sectionExtra) {
                sectionExtra.style.display = 'none';
            }
            return;
        }
        
        // Show section
        if (sectionExtra) {
            sectionExtra.style.display = 'block';
        }
        
        const allLines = extraDisplay.querySelectorAll('[data-line]');
        const visibleLines = [];
        
        allLines.forEach(line => {
            if (activeFilters.extra) {
                line.style.display = 'block';
                visibleLines.push(line);
            } else {
                line.style.display = 'none';
            }
        });
        
        // Update commas: remove from last visible item, ensure others have commas
        visibleLines.forEach((line, index) => {
            const span = line.querySelector('span');
            if (span) {
                const content = span.textContent.trim();
                const hasComma = content.endsWith(',');
                const isLast = index === visibleLines.length - 1;
                
                if (isLast && hasComma) {
                    // Remove comma from last item
                    span.textContent = content.slice(0, -1);
                } else if (!isLast && !hasComma) {
                    // Add comma to non-last items
                    span.textContent = content + ',';
                }
            }
        });
    });
}
