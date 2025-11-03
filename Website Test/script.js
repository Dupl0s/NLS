// Global Variables
let lapTimesData = [];
let sectorTimesData = [];
let currentChart = null;
let sectorCharts = {};

// Intelligentes CSV-Parsing basierend auf Header-Position
function parseCSV(csvContent, delimiter = ';') {
    try {
        console.log('CSV-Parsing gestartet...');
        
        // Entferne BOM falls vorhanden und normalisiere Line Endings
        csvContent = csvContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        
        const lines = csvContent.trim().split('\n');
        console.log(`Gefundene Zeilen: ${lines.length}`);
        
        if (lines.length < 2) {
            throw new Error('CSV-Datei ist leer oder hat keine Daten');
        }
        
        // Analysiere Header-Zeile um Spalten-Positionen zu finden
        const headerLine = lines[0];
        console.log('Header-Zeile Länge:', headerLine.length);
        
        const headers = headerLine.split(delimiter);
        console.log(`${headers.length} Spalten gefunden`);
        
        // Finde wichtige Spalten-Positionen
        const columnPositions = {};
        // Erweiterte Liste für beide CSV-Typen
        const importantColumns = [
            'STNR', 'BEWERBER', 'TEAM', 'RUNDE', 'RUNDE_NR', 'RUNDENZEIT_SEKUNDEN', 'FAHRZEUG', 'KLASSEKURZ',
            'SEKTOR1_ZEIT', 'SEKTOR2_ZEIT', 'SEKTOR3_ZEIT', 'SEKTOR4_ZEIT', 'SEKTOR5_ZEIT',
            'SEKTOR1_KMH', 'SEKTOR2_KMH', 'SEKTOR3_KMH', 'SEKTOR4_KMH', 'SEKTOR5_KMH', 'TOPSPEED_KMH'
        ];
        
        headers.forEach((header, index) => {
            const cleanHeader = header.trim();
            if (importantColumns.includes(cleanHeader)) {
                columnPositions[cleanHeader] = index;
                console.log(`Spalte ${cleanHeader} gefunden an Position ${index}`);
            }
        });
        
        // Prüfe ob Team-Spalte gefunden wurde (BEWERBER oder TEAM)
        if (!columnPositions.BEWERBER && !columnPositions.TEAM) {
            throw new Error('Keine Team-Spalte (BEWERBER oder TEAM) in der CSV-Datei gefunden');
        }
        
        const data = [];
        
        for (let i = 1; i < lines.length; i++) {
            if (lines[i].trim() === '') continue;
            
            // Parse jede Zeile sorgfältig
            const values = [];
            let current = '';
            let inQuotes = false;
            
            // Behandle jedes Zeichen einzeln für korrekte Semikolon-Behandlung
            for (let j = 0; j < lines[i].length; j++) {
                const char = lines[i][j];
                if (char === '"') {
                    inQuotes = !inQuotes;
                } else if (char === delimiter && !inQuotes) {
                    values.push(current.trim());
                    current = '';
                } else {
                    current += char;
                }
            }
            values.push(current.trim()); // Letzter Wert
            
            // Erstelle Zeilen-Objekt nur mit wichtigen Spalten
            const row = {};
            
            Object.keys(columnPositions).forEach(column => {
                const position = columnPositions[column];
                row[column] = values[position] || '';
            });
            
            // Füge auch Fahrer-Informationen hinzu
            for (let f = 1; f <= 8; f++) {
                const namePos = headers.findIndex(h => h.trim() === `FAHRER${f}_NAME`);
                const vornamePos = headers.findIndex(h => h.trim() === `FAHRER${f}_VORNAME`);
                
                if (namePos >= 0) row[`FAHRER${f}_NAME`] = values[namePos] || '';
                if (vornamePos >= 0) row[`FAHRER${f}_VORNAME`] = values[vornamePos] || '';
            }
            
            // Debug: Zeige Team-Werte der ersten paar Zeilen
            if (i <= 5) {
                console.log(`Zeile ${i} - BEWERBER: "${row.BEWERBER}", Runde: ${row.RUNDE}, Zeit: ${row.RUNDENZEIT_SEKUNDEN}`);
            }
            
            data.push(row);
        }
        
        console.log(`${data.length} Datenzeilen erfolgreich geparst`);
        
        // Test: Sammle alle Team-Werte
        const teamValues = data.map(row => row.BEWERBER);
        const uniqueTeams = [...new Set(teamValues)].filter(team => team && team.trim() !== '');
        console.log(`Teams in CSV gefunden: ${uniqueTeams.length}`);
        console.log('Erste 10 Teams:', uniqueTeams.slice(0, 10));
        
        return data;
    } catch (error) {
        console.error('CSV-Parsing Fehler:', error);
        throw error;
    }
}

function formatTime(seconds) {
    if (!seconds || seconds === '-' || isNaN(seconds)) return '-';
    
    const totalSeconds = Math.round(parseFloat(seconds));
    const minutes = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

// Klassen-Selector aktualisieren
function updateClassSelector() {
    console.log('updateClassSelector aufgerufen');
    const selector = document.getElementById('classSelector');
    
    // Entferne alten Event Listener
    const newSelector = selector.cloneNode(true);
    selector.parentNode.replaceChild(newSelector, selector);
    
    newSelector.innerHTML = '<option value="">Klasse auswählen...</option>';
    
    if (lapTimesData.length === 0) {
        console.log('Keine lapTimesData verfügbar');
        return;
    }
    
    // Sammle alle Klassen
    const classes = [...new Set(lapTimesData.map(row => row.KLASSEKURZ))].filter(cls => cls && cls.trim() !== '');
    
    console.log(`${classes.length} Klassen gefunden:`, classes);
    
    if (classes.length === 0) {
        newSelector.innerHTML = '<option value="">Keine Klassen gefunden</option>';
        return;
    }
    
    classes.sort().forEach(cls => {
        const option = document.createElement('option');
        option.value = cls;
        option.textContent = cls;
        newSelector.appendChild(option);
    });
    
    // Event Listener hinzufügen
    newSelector.addEventListener('change', function() {
        const selectedClass = this.value;
        console.log('Klasse ausgewählt:', selectedClass);
        updateTeamSelector(selectedClass);
    });
    
    console.log('Klassen-Selector erfolgreich aktualisiert');
}

// Team-Selector basierend auf ausgewählter Klasse aktualisieren
function updateTeamSelector(selectedClass = null) {
    console.log('updateTeamSelector aufgerufen für Klasse:', selectedClass);
    const selector = document.getElementById('mainTeamSelector');
    
    // Entferne alten Event Listener
    const newSelector = selector.cloneNode(true);
    selector.parentNode.replaceChild(newSelector, selector);
    
    if (!selectedClass) {
        newSelector.innerHTML = '<option value="">Erst Klasse auswählen</option>';
        newSelector.disabled = true;
        return;
    }
    
    newSelector.disabled = false;
    newSelector.innerHTML = '<option value="">Team auswählen...</option>';
    
    if (lapTimesData.length === 0) {
        console.log('Keine lapTimesData verfügbar');
        return;
    }
    
    // Filtere Teams nach ausgewählter Klasse und erstelle eindeutige Einträge basierend auf STNR
    const teamsInClass = lapTimesData
        .filter(row => row.KLASSEKURZ === selectedClass && row.BEWERBER && row.BEWERBER.trim() !== '')
        .map(row => ({
            stnr: row.STNR,
            name: row.BEWERBER,
            display: `${row.STNR} - ${row.BEWERBER}`,
            key: `${row.STNR}_${row.BEWERBER}`
        }));
    
    // Eindeutige Teams basierend auf STNR + Name
    const uniqueTeamsMap = new Map();
    teamsInClass.forEach(team => {
        if (!uniqueTeamsMap.has(team.key)) {
            uniqueTeamsMap.set(team.key, team);
        }
    });
    
    const uniqueTeams = Array.from(uniqueTeamsMap.values()).sort((a, b) => a.display.localeCompare(b.display));
    
    console.log(`${uniqueTeams.length} Teams in Klasse ${selectedClass} gefunden:`, uniqueTeams.slice(0, 10));
    
    if (uniqueTeams.length === 0) {
        newSelector.innerHTML = '<option value="">Keine Teams in dieser Klasse</option>';
        return;
    }
    
    uniqueTeams.forEach(team => {
        const option = document.createElement('option');
        option.value = team.key;  // Verwende key als value (STNR_TEAMNAME)
        option.textContent = team.display.length > 60 ? team.display.substring(0, 60) + '...' : team.display;
        newSelector.appendChild(option);
    });
    
    // Aktualisiere auch den Vergleichs-Selector
    updateCompareTeamSelector(selectedClass, uniqueTeams);
    
    // Event Listener hinzufügen
    newSelector.addEventListener('change', function() {
        const selectedTeam = this.value;
        console.log('Team ausgewählt:', selectedTeam);
        if (selectedTeam) {
            showTeamData(selectedTeam);
        } else {
            hideTeamData();
        }
    });
    
    console.log('Team-Selector erfolgreich aktualisiert für Klasse:', selectedClass);
}

// Vergleichs-Team-Selector aktualisieren
function updateCompareTeamSelector(selectedClass, uniqueTeams) {
    const selector = document.getElementById('compareTeamSelector');
    
    // Entferne alten Event Listener
    const newSelector = selector.cloneNode(true);
    selector.parentNode.replaceChild(newSelector, selector);
    
    if (!selectedClass || uniqueTeams.length === 0) {
        newSelector.innerHTML = '<option value="">Team 2 für Vergleich auswählen...</option>';
        newSelector.disabled = true;
        return;
    }
    
    newSelector.disabled = false;
    newSelector.innerHTML = '<option value="">Team 2 für Vergleich auswählen...</option>';
    
    uniqueTeams.forEach(team => {
        const option = document.createElement('option');
        option.value = team.key;
        option.textContent = team.display.length > 60 ? team.display.substring(0, 60) + '...' : team.display;
        newSelector.appendChild(option);
    });
    
    // Event Listener hinzufügen
    newSelector.addEventListener('change', function() {
        const selectedCompareTeam = this.value;
        const mainTeam = document.getElementById('mainTeamSelector').value;
        console.log('Vergleichs-Team ausgewählt:', selectedCompareTeam);
        if (mainTeam && selectedCompareTeam) {
            // Beide Teams ausgewählt - erstelle Vergleichs-Charts
            createComparisonCharts(mainTeam, selectedCompareTeam);
        } else if (mainTeam) {
            // Nur Haupt-Team - zeige normale Charts
            showTeamData(mainTeam);
        }
    });
}

function showLoading() {
    document.getElementById('loadingOverlay').classList.remove('hidden');
}

function hideLoading() {
    document.getElementById('loadingOverlay').classList.add('hidden');
}

function showError(message) {
    document.getElementById('errorMessage').textContent = message;
    document.getElementById('errorModal').classList.remove('hidden');
}

function closeErrorModal() {
    document.getElementById('errorModal').classList.add('hidden');
}

// File Upload Handlers
document.getElementById('lapTimesFile').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        document.getElementById('lapTimesStatus').textContent = `Datei geladen: ${file.name}`;
        document.getElementById('lapTimesStatus').classList.add('success');
        
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                showLoading();
                lapTimesData = parseCSV(e.target.result);
                updateClassSelector();
                hideLoading();
            } catch (error) {
                console.error('Fehler:', error);
                hideLoading();
                showError('Fehler beim Laden der CSV-Datei: ' + error.message);
            }
        };
        reader.readAsText(file);
    }
});

document.getElementById('sectorTimesFile').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        document.getElementById('sectorTimesStatus').textContent = `Datei geladen: ${file.name}`;
        document.getElementById('sectorTimesStatus').classList.add('success');
        
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                showLoading();
                sectorTimesData = parseCSV(e.target.result);
                console.log('Sektorzeiten Daten geladen:', sectorTimesData.length, 'Zeilen');
                updateSectorView();
                
                // Wenn bereits ein Team ausgewählt ist, aktualisiere die Sektor-Charts
                const selectedTeam = document.getElementById('mainTeamSelector').value;
                if (selectedTeam) {
                    updateSectorCharts(selectedTeam);
                }
                
                hideLoading();
            } catch (error) {
                console.error('Fehler:', error);
                hideLoading();
                showError('Fehler beim Laden der Sektorzeiten-Datei: ' + error.message);
            }
        };
        reader.readAsText(file);
    }
});

// Sektorzeiten File Upload Handler
document.getElementById('sectorTimesFile').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        document.getElementById('sectorTimesStatus').textContent = `Datei geladen: ${file.name}`;
        document.getElementById('sectorTimesStatus').classList.add('success');
        
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                showLoading();
                sectorTimesData = parseCSV(e.target.result);
                console.log('Sektorzeiten Daten geladen:', sectorTimesData.length, 'Zeilen');
                updateSectorView();
                
                // Wenn bereits ein Team ausgewählt ist, aktualisiere die Sektor-Charts
                const selectedTeam = document.getElementById('mainTeamSelector').value;
                if (selectedTeam) {
                    updateSectorCharts(selectedTeam);
                }
                
                hideLoading();
            } catch (error) {
                console.error('Fehler:', error);
                hideLoading();
                showError('Fehler beim Laden der Sektorzeiten-Datei: ' + error.message);
            }
        };
        reader.readAsText(file);
    }
});

// Tab Navigation
document.querySelectorAll('.tab-button').forEach(button => {
    button.addEventListener('click', function() {
        const targetTab = this.dataset.tab;
        
        // Update button states
        document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
        this.classList.add('active');
        
        // Update content visibility
        document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
        const targetContent = document.getElementById(targetTab);
        if (targetContent) {
            targetContent.classList.add('active');
        }
        
        // Update charts if needed
        setTimeout(() => {
            if (targetTab === 'sectors') {
                updateSectorChartsIfNeeded();
            }
        }, 100);
    });
});

// Team-Daten anzeigen
function showTeamData(teamKey) {
    console.log('Zeige Daten für Team-Key:', teamKey);
    
    // Parse teamKey (Format: "STNR_TEAMNAME")
    const [stnr, ...teamNameParts] = teamKey.split('_');
    const teamName = teamNameParts.join('_');
    
    console.log('Debugging Team-Filter:');
    console.log('- teamKey:', teamKey);
    console.log('- stnr:', stnr);
    console.log('- teamName:', teamName);
    console.log('- lapTimesData.length:', lapTimesData.length);
    
    // Schaue dir die ersten paar Zeilen an
    if (lapTimesData.length > 0) {
        console.log('Erste Zeile STNR:', lapTimesData[0].STNR, 'Type:', typeof lapTimesData[0].STNR);
        console.log('Erste Zeile BEWERBER:', lapTimesData[0].BEWERBER);
    }
    
    // Filtere Daten für das ausgewählte Team basierend auf STNR UND Teamname
    // Konvertiere beide zu Strings um Type-Mismatch zu vermeiden
    let teamData = lapTimesData.filter(row => 
        String(row.STNR) === String(stnr) && row.BEWERBER === teamName
    );
    console.log(`${teamData.length} Runden für Team ${stnr} - ${teamName} gefunden (mit STNR-Filter)`);
    
    // Fallback: Wenn mit STNR keine Daten gefunden, probiere nur Teamname
    if (teamData.length === 0) {
        console.log('Kein Match mit STNR, probiere nur Teamname...');
        teamData = lapTimesData.filter(row => row.BEWERBER === teamName);
        console.log(`${teamData.length} Runden nur mit Teamname-Filter gefunden`);
    }
    
    // Zusätzliches Debugging wenn keine Daten gefunden
    if (teamData.length === 0) {
        console.log('Verfügbare STNR Werte (erste 10):', [...new Set(lapTimesData.map(row => row.STNR))].slice(0, 10));
        console.log('Verfügbare BEWERBER Werte (erste 10):', [...new Set(lapTimesData.map(row => row.BEWERBER))].slice(0, 10));
        showError('Keine Daten für dieses Team gefunden');
        return;
    }
    
    // Verstecke Placeholder, zeige Tab-Container
    document.getElementById('placeholder').style.display = 'none';
    document.getElementById('tabContentContainer').style.display = 'block';
    
    // Verstecke Vergleichstabelle bei Einzelteam-Ansicht
    document.getElementById('comparisonTableSection').style.display = 'none';
    
    // Update Team Header
    const selectedClass = document.getElementById('classSelector').value;
    document.getElementById('teamName').textContent = `${stnr} - ${teamName}`;
    document.getElementById('teamClass').textContent = selectedClass || teamData[0].KLASSEKURZ || 'Unbekannt';
    document.getElementById('teamHeader').style.display = 'flex';
    
    // Update Statistiken
    updateTeamStats(teamData, teamName);
    
    // Update Chart
    updateTeamChart(teamData, stnr, teamName);
    
    // Update Team Info
    updateTeamInfo(teamData);
    
    // Update Sektorzeiten wenn verfügbar
    if (sectorTimesData.length > 0) {
        updateSectorCharts(teamName);
    }
}

function hideTeamData() {
    document.getElementById('placeholder').style.display = 'block';
    document.getElementById('tabContentContainer').style.display = 'none';
    document.getElementById('teamHeader').style.display = 'none';
    
    if (currentChart) {
        currentChart.destroy();
        currentChart = null;
    }
    
    // Clear sector charts
    Object.values(sectorCharts).forEach(chart => {
        if (chart) chart.destroy();
    });
    sectorCharts = {};
}

// Team-Statistiken aktualisieren
function updateTeamStats(teamData, teamName) {
    // Gesamte Runden
    document.getElementById('teamTotalLaps').textContent = teamData.length;
    
    // Beste Rundenzeit finden
    const validTimes = teamData
        .map(row => parseFloat(row.RUNDENZEIT_SEKUNDEN ? row.RUNDENZEIT_SEKUNDEN.replace(',', '.') : '0'))
        .filter(time => !isNaN(time) && time > 0);
    
    if (validTimes.length > 0) {
        const bestTime = Math.min(...validTimes);
        const avgTime = validTimes.reduce((a, b) => a + b, 0) / validTimes.length;
        
        document.getElementById('teamBestTime').textContent = formatTime(bestTime);
        document.getElementById('teamAvgTime').textContent = formatTime(avgTime);
    } else {
        document.getElementById('teamBestTime').textContent = '-';
        document.getElementById('teamAvgTime').textContent = '-';
    }
    
    // Fahrzeug
    const vehicle = teamData[0].FAHRZEUG || 'Unbekannt';
    document.getElementById('teamVehicle').textContent = vehicle;
}

// Team-Chart erstellen
function updateTeamChart(teamData, stnr, teamName) {
    const ctx = document.getElementById('lapTimesChart').getContext('2d');
    
    if (currentChart) {
        currentChart.destroy();
    }
    
    // Bereite Daten für Chart vor - nur beste Zeit pro Runde
    const allLapData = [];
    
    teamData.forEach(row => {
        const lapNumber = parseInt(row.RUNDE);
        const timeStr = row.RUNDENZEIT_SEKUNDEN;
        
        if (!isNaN(lapNumber) && timeStr && timeStr !== '') {
            const time = parseFloat(timeStr.replace(',', '.'));
            if (!isNaN(time) && time > 0) {
                allLapData.push({ x: lapNumber, y: time });
            }
        }
    });
    
    // Gruppiere nach Rundennummer und nimm die beste (schnellste) Zeit pro Runde
    const uniqueLaps = {};
    allLapData.forEach(point => {
        if (!uniqueLaps[point.x] || point.y < uniqueLaps[point.x].y) {
            uniqueLaps[point.x] = { x: point.x, y: point.y };
        }
    });
    
    // Erstelle finale Daten und sortiere nach Rundennummer
    const lapData = Object.values(uniqueLaps).sort((a, b) => a.x - b.x);
    
    console.log(`Chart-Daten für ${stnr} - ${teamName}: ${lapData.length} Runden`);
    console.log('Lap Data:', lapData.slice(0, 3)); // Zeige erste 3 Datenpunkte
    
    if (lapData.length === 0) {
        console.log('Keine gültigen Lap-Daten gefunden!');
        document.getElementById('chartTitle').textContent = `🕒 Rundenzeiten: ${stnr} - ${teamName} (Keine Daten)`;
        return; // Beende Funktion wenn keine Daten
    }
    
    // Update Chart Title
    document.getElementById('chartTitle').textContent = `🕒 Rundenzeiten: ${stnr} - ${teamName}`;
    
    currentChart = new Chart(ctx, {
        type: 'line',
        data: {
            datasets: [{
                label: 'Rundenzeit',
                data: lapData,
                borderColor: 'rgba(225, 6, 0, 1)',
                backgroundColor: 'rgba(225, 6, 0, 0.1)',
                borderWidth: 3,
                fill: false,
                tension: 0.1,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: 'rgba(225, 6, 0, 1)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: `Rundenzeiten Verlauf - ${teamName}`,
                    font: { size: 16 }
                },
                tooltip: {
                    callbacks: {
                        title: function(context) {
                            return `Runde ${context[0].parsed.x}`;
                        },
                        label: function(context) {
                            return `Zeit: ${formatTime(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: {
                        display: true,
                        text: 'Rundennummer'
                    }
                },
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    },
                    title: {
                        display: true,
                        text: 'Rundenzeit'
                    }
                }
            },
            interaction: {
                intersect: false,
                mode: 'index'
            }
        }
    });
}

// Vergleichs-Charts erstellen
function createComparisonCharts(team1Key, team2Key) {
    console.log('Erstelle Vergleichs-Charts für:', team1Key, 'vs', team2Key);
    
    // Parse team keys
    const [stnr1, ...teamNameParts1] = team1Key.split('_');
    const teamName1 = teamNameParts1.join('_');
    const [stnr2, ...teamNameParts2] = team2Key.split('_');
    const teamName2 = teamNameParts2.join('_');
    
    // Hole Daten für beide Teams
    let team1Data = lapTimesData.filter(row => 
        String(row.STNR) === String(stnr1) && row.BEWERBER === teamName1
    );
    let team2Data = lapTimesData.filter(row => 
        String(row.STNR) === String(stnr2) && row.BEWERBER === teamName2
    );
    
    // Fallback falls keine Daten gefunden
    if (team1Data.length === 0) {
        team1Data = lapTimesData.filter(row => row.BEWERBER === teamName1);
    }
    if (team2Data.length === 0) {
        team2Data = lapTimesData.filter(row => row.BEWERBER === teamName2);
    }
    
    if (team1Data.length === 0 || team2Data.length === 0) {
        showError('Nicht genug Daten für Vergleich gefunden');
        return;
    }
    
    // Zeige Team-Container
    document.getElementById('placeholder').style.display = 'none';
    document.getElementById('tabContentContainer').style.display = 'block';
    
    // Update Team Header für Vergleich
    document.getElementById('teamName').textContent = `${stnr1} - ${teamName1} vs ${stnr2} - ${teamName2}`;
    document.getElementById('teamClass').textContent = 'Vergleich';
    document.getElementById('teamHeader').style.display = 'flex';
    
    // Erstelle Vergleichs-Chart
    createComparisonLapChart(team1Data, team2Data, stnr1, teamName1, stnr2, teamName2);
    
    // Erstelle Vergleichstabelle
    createComparisonTable(team1Data, team2Data, stnr1, teamName1, stnr2, teamName2);
    
    // Update Sektor-Charts für Vergleich
    if (sectorTimesData.length > 0) {
        createComparisonSectorCharts(team1Key, team2Key);
    }
}

// Vergleichs-Rundenzeiten-Chart
function createComparisonLapChart(team1Data, team2Data, stnr1, teamName1, stnr2, teamName2) {
    const ctx = document.getElementById('lapTimesChart').getContext('2d');
    
    if (currentChart) {
        currentChart.destroy();
    }
    
    // Bereite Daten für Team 1 vor
    const team1LapData = [];
    team1Data.forEach(row => {
        const lapNumber = parseInt(row.RUNDE);
        const timeStr = row.RUNDENZEIT_SEKUNDEN;
        if (!isNaN(lapNumber) && timeStr && timeStr !== '') {
            const time = parseFloat(timeStr.replace(',', '.'));
            if (!isNaN(time) && time > 0) {
                team1LapData.push({ x: lapNumber, y: time });
            }
        }
    });
    
    // Bereite Daten für Team 2 vor
    const team2LapData = [];
    team2Data.forEach(row => {
        const lapNumber = parseInt(row.RUNDE);
        const timeStr = row.RUNDENZEIT_SEKUNDEN;
        if (!isNaN(lapNumber) && timeStr && timeStr !== '') {
            const time = parseFloat(timeStr.replace(',', '.'));
            if (!isNaN(time) && time > 0) {
                team2LapData.push({ x: lapNumber, y: time });
            }
        }
    });
    
    // Entferne Duplikate für beide Teams
    const uniqueTeam1 = {};
    team1LapData.forEach(point => {
        if (!uniqueTeam1[point.x] || point.y < uniqueTeam1[point.x].y) {
            uniqueTeam1[point.x] = { x: point.x, y: point.y };
        }
    });
    
    const uniqueTeam2 = {};
    team2LapData.forEach(point => {
        if (!uniqueTeam2[point.x] || point.y < uniqueTeam2[point.x].y) {
            uniqueTeam2[point.x] = { x: point.x, y: point.y };
        }
    });
    
    const finalTeam1Data = Object.values(uniqueTeam1).sort((a, b) => a.x - b.x);
    const finalTeam2Data = Object.values(uniqueTeam2).sort((a, b) => a.x - b.x);
    
    // Update Chart Title
    document.getElementById('chartTitle').textContent = `🕒 Rundenzeiten Vergleich: ${stnr1}-${teamName1} vs ${stnr2}-${teamName2}`;
    
    currentChart = new Chart(ctx, {
        type: 'line',
        data: {
            datasets: [{
                label: `${stnr1} - ${teamName1}`,
                data: finalTeam1Data,
                borderColor: 'rgba(225, 6, 0, 1)',
                backgroundColor: 'rgba(225, 6, 0, 0.1)',
                borderWidth: 3,
                fill: false,
                tension: 0.1,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: 'rgba(225, 6, 0, 1)'
            }, {
                label: `${stnr2} - ${teamName2}`,
                data: finalTeam2Data,
                borderColor: 'rgba(16, 185, 129, 1)',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                borderWidth: 3,
                fill: false,
                tension: 0.1,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: 'rgba(16, 185, 129, 1)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: `Rundenzeiten Vergleich`,
                    font: { size: 16 }
                },
                tooltip: {
                    callbacks: {
                        title: function(context) {
                            return `Runde ${context[0].parsed.x}`;
                        },
                        label: function(context) {
                            return `${context.dataset.label}: ${formatTime(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: {
                        display: true,
                        text: 'Rundennummer'
                    }
                },
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    },
                    title: {
                        display: true,
                        text: 'Rundenzeit'
                    }
                }
            },
            interaction: {
                intersect: false,
                mode: 'index'
            }
        }
    });
}

// Vergleichstabelle erstellen
function createComparisonTable(team1Data, team2Data, stnr1, teamName1, stnr2, teamName2) {
    console.log('Erstelle Vergleichstabelle für:', stnr1, teamName1, 'vs', stnr2, teamName2);
    
    // Zeige Tabellen-Sektion
    document.getElementById('comparisonTableSection').style.display = 'block';
    
    // Bereite Rundenzeiten vor und entferne Duplikate
    const team1Times = {};
    team1Data.forEach(row => {
        const lapNumber = parseInt(row.RUNDE);
        const timeStr = row.RUNDENZEIT_SEKUNDEN;
        if (!isNaN(lapNumber) && timeStr && timeStr !== '') {
            const time = parseFloat(timeStr.replace(',', '.'));
            if (!isNaN(time) && time > 0) {
                if (!team1Times[lapNumber] || time < team1Times[lapNumber]) {
                    team1Times[lapNumber] = time;
                }
            }
        }
    });
    
    const team2Times = {};
    team2Data.forEach(row => {
        const lapNumber = parseInt(row.RUNDE);
        const timeStr = row.RUNDENZEIT_SEKUNDEN;
        if (!isNaN(lapNumber) && timeStr && timeStr !== '') {
            const time = parseFloat(timeStr.replace(',', '.'));
            if (!isNaN(time) && time > 0) {
                if (!team2Times[lapNumber] || time < team2Times[lapNumber]) {
                    team2Times[lapNumber] = time;
                }
            }
        }
    });
    
    // Sammle alle verfügbaren Runden
    const allLaps = [...new Set([...Object.keys(team1Times), ...Object.keys(team2Times)])].map(lap => parseInt(lap)).sort((a, b) => a - b);
    
    // Berechne kumulative Zeiten und Intervalle
    let team1Cumulative = 0;
    let team2Cumulative = 0;
    
    const tableBody = document.getElementById('comparisonTableBody');
    tableBody.innerHTML = '';
    
    allLaps.forEach(lap => {
        const team1Time = team1Times[lap];
        const team2Time = team2Times[lap];
        
        if (team1Time && team2Time) {
            // Addiere zu kumulativen Zeiten
            team1Cumulative += team1Time;
            team2Cumulative += team2Time;
            
            // Berechne Differenz (positiv = Team2 schneller)
            const lapDiff = team1Time - team2Time;
            
            // Berechne Intervall (kumulative Differenz)
            const interval = team1Cumulative - team2Cumulative;
            
            // Berechne Gewinn/Verlust zur vorherigen Runde
            let gainLoss = '';
            const prevRow = tableBody.lastElementChild;
            if (prevRow) {
                const prevInterval = parseFloat(prevRow.dataset.interval || 0);
                const currentGainLoss = interval - prevInterval;
                gainLoss = currentGainLoss;
            } else {
                gainLoss = interval; // Erste Runde
            }
            
            // Erstelle Tabellenzeile
            const row = document.createElement('tr');
            row.dataset.interval = interval.toString();
            
            row.innerHTML = `
                <td class="lap-number">${lap}</td>
                <td class="time-cell">${formatTime(team1Time)}</td>
                <td class="time-cell">${formatTime(team2Time)}</td>
                <td class="diff-cell ${lapDiff > 0 ? 'diff-positive' : 'diff-negative'}">
                    ${lapDiff > 0 ? '+' : ''}${formatTime(Math.abs(lapDiff))}
                </td>
                <td class="interval-cell ${interval > 0 ? 'diff-positive' : 'diff-negative'}">
                    ${interval > 0 ? '+' : ''}${formatTime(Math.abs(interval))}
                </td>
                <td class="gain-loss-cell ${gainLoss > 0 ? 'gain-negative' : 'gain-positive'}">
                    ${gainLoss > 0 ? '+' : ''}${formatTime(Math.abs(gainLoss))}
                </td>
            `;
            
            tableBody.appendChild(row);
        }
    });
    
    console.log(`Vergleichstabelle erstellt mit ${allLaps.length} Runden`);
}

// Vergleichs-Sektor-Charts
function createComparisonSectorCharts(team1Key, team2Key) {
    // Parse team keys für Sektorzeiten
    const [stnr1, ...teamNameParts1] = team1Key.split('_');
    const teamName1 = teamNameParts1.join('_');
    const [stnr2, ...teamNameParts2] = team2Key.split('_');
    const teamName2 = teamNameParts2.join('_');
    
    // Bestimme Team-Spalte für Sektorzeiten
    let teamColumn = 'BEWERBER';
    const possibleColumns = ['BEWERBER', 'TEAM', 'Team'];
    for (let col of possibleColumns) {
        if (sectorTimesData.length > 0 && sectorTimesData[0][col] !== undefined) {
            teamColumn = col;
            break;
        }
    }
    
    // Hole Sektorzeiten für beide Teams
    const team1SectorData = sectorTimesData.filter(row => 
        String(row.STNR) === String(stnr1) && row[teamColumn] === teamName1
    );
    const team2SectorData = sectorTimesData.filter(row => 
        String(row.STNR) === String(stnr2) && row[teamColumn] === teamName2
    );
    
    if (team1SectorData.length > 0 && team2SectorData.length > 0) {
        createComparisonSectorTimesChart(team1SectorData, team2SectorData, stnr1, teamName1, stnr2, teamName2);
        createComparisonSectorSpeedsChart(team1SectorData, team2SectorData, stnr1, teamName1, stnr2, teamName2);
        createComparisonSectorProgressChart(team1SectorData, team2SectorData, stnr1, teamName1, stnr2, teamName2);
    }
}

// Vergleichs-Sektorzeiten-Übersicht-Chart
function createComparisonSectorTimesChart(team1Data, team2Data, stnr1, teamName1, stnr2, teamName2) {
    const ctx = document.getElementById('sectorTimesChart').getContext('2d');
    
    if (sectorCharts.times) {
        sectorCharts.times.destroy();
    }
    
    // Sammle Sektorzeiten für beide Teams
    const sectors = ['SEKTOR1_ZEIT', 'SEKTOR2_ZEIT', 'SEKTOR3_ZEIT', 'SEKTOR4_ZEIT', 'SEKTOR5_ZEIT'];
    const sectorLabels = ['Sektor 1', 'Sektor 2', 'Sektor 3', 'Sektor 4', 'Sektor 5'];
    
    // Team 1 Durchschnitt und Beste Zeiten
    const team1AvgTimes = sectors.map(sector => {
        const times = team1Data
            .map(row => parseTimeToSeconds(row[sector]))
            .filter(time => time > 0);
        return times.length > 0 ? times.reduce((a, b) => a + b) / times.length : 0;
    });
    
    const team1BestTimes = sectors.map(sector => {
        const times = team1Data
            .map(row => parseTimeToSeconds(row[sector]))
            .filter(time => time > 0);
        return times.length > 0 ? Math.min(...times) : 0;
    });
    
    // Team 2 Durchschnitt und Beste Zeiten
    const team2AvgTimes = sectors.map(sector => {
        const times = team2Data
            .map(row => parseTimeToSeconds(row[sector]))
            .filter(time => time > 0);
        return times.length > 0 ? times.reduce((a, b) => a + b) / times.length : 0;
    });
    
    const team2BestTimes = sectors.map(sector => {
        const times = team2Data
            .map(row => parseTimeToSeconds(row[sector]))
            .filter(time => time > 0);
        return times.length > 0 ? Math.min(...times) : 0;
    });
    
    sectorCharts.times = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sectorLabels,
            datasets: [{
                label: `${stnr1}-${teamName1} Ø`,
                data: team1AvgTimes,
                backgroundColor: 'rgba(225, 6, 0, 0.6)',
                borderColor: 'rgba(225, 6, 0, 1)',
                borderWidth: 2
            }, {
                label: `${stnr1}-${teamName1} Beste`,
                data: team1BestTimes,
                backgroundColor: 'rgba(225, 6, 0, 0.8)',
                borderColor: 'rgba(225, 6, 0, 1)',
                borderWidth: 2
            }, {
                label: `${stnr2}-${teamName2} Ø`,
                data: team2AvgTimes,
                backgroundColor: 'rgba(16, 185, 129, 0.6)',
                borderColor: 'rgba(16, 185, 129, 1)',
                borderWidth: 2
            }, {
                label: `${stnr2}-${teamName2} Beste`,
                data: team2BestTimes,
                backgroundColor: 'rgba(16, 185, 129, 0.8)',
                borderColor: 'rgba(16, 185, 129, 1)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: `Sektorzeiten Vergleich: ${stnr1}-${teamName1} vs ${stnr2}-${teamName2}`,
                    font: { size: 14 }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${formatTime(context.raw)}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    }
                }
            }
        }
    });
}

// Vergleichs-Geschwindigkeiten-Chart
function createComparisonSectorSpeedsChart(team1Data, team2Data, stnr1, teamName1, stnr2, teamName2) {
    const ctx = document.getElementById('sectorSpeedsChart').getContext('2d');
    
    if (sectorCharts.speeds) {
        sectorCharts.speeds.destroy();
    }
    
    const speedFields = ['SEKTOR1_KMH', 'SEKTOR2_KMH', 'SEKTOR3_KMH', 'SEKTOR4_KMH', 'SEKTOR5_KMH', 'TOPSPEED_KMH'];
    const speedLabels = ['Sektor 1', 'Sektor 2', 'Sektor 3', 'Sektor 4', 'Sektor 5', 'Topspeed'];
    
    // Team 1 Geschwindigkeiten
    const team1AvgSpeeds = speedFields.map(field => {
        const speeds = team1Data
            .map(row => parseFloat(row[field]))
            .filter(speed => !isNaN(speed) && speed > 0);
        return speeds.length > 0 ? speeds.reduce((a, b) => a + b) / speeds.length : 0;
    });
    
    const team1MaxSpeeds = speedFields.map(field => {
        const speeds = team1Data
            .map(row => parseFloat(row[field]))
            .filter(speed => !isNaN(speed) && speed > 0);
        return speeds.length > 0 ? Math.max(...speeds) : 0;
    });
    
    // Team 2 Geschwindigkeiten
    const team2AvgSpeeds = speedFields.map(field => {
        const speeds = team2Data
            .map(row => parseFloat(row[field]))
            .filter(speed => !isNaN(speed) && speed > 0);
        return speeds.length > 0 ? speeds.reduce((a, b) => a + b) / speeds.length : 0;
    });
    
    const team2MaxSpeeds = speedFields.map(field => {
        const speeds = team2Data
            .map(row => parseFloat(row[field]))
            .filter(speed => !isNaN(speed) && speed > 0);
        return speeds.length > 0 ? Math.max(...speeds) : 0;
    });
    
    sectorCharts.speeds = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: speedLabels,
            datasets: [{
                label: `${stnr1}-${teamName1} Ø`,
                data: team1AvgSpeeds,
                backgroundColor: 'rgba(225, 6, 0, 0.2)',
                borderColor: 'rgba(225, 6, 0, 1)',
                borderWidth: 2,
                pointBackgroundColor: 'rgba(225, 6, 0, 1)'
            }, {
                label: `${stnr1}-${teamName1} Max`,
                data: team1MaxSpeeds,
                backgroundColor: 'rgba(225, 6, 0, 0.1)',
                borderColor: 'rgba(225, 6, 0, 0.7)',
                borderWidth: 2,
                borderDash: [5, 5],
                pointBackgroundColor: 'rgba(225, 6, 0, 0.7)'
            }, {
                label: `${stnr2}-${teamName2} Ø`,
                data: team2AvgSpeeds,
                backgroundColor: 'rgba(16, 185, 129, 0.2)',
                borderColor: 'rgba(16, 185, 129, 1)',
                borderWidth: 2,
                pointBackgroundColor: 'rgba(16, 185, 129, 1)'
            }, {
                label: `${stnr2}-${teamName2} Max`,
                data: team2MaxSpeeds,
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                borderColor: 'rgba(16, 185, 129, 0.7)',
                borderWidth: 2,
                borderDash: [5, 5],
                pointBackgroundColor: 'rgba(16, 185, 129, 0.7)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: `Geschwindigkeits-Vergleich: ${stnr1}-${teamName1} vs ${stnr2}-${teamName2}`,
                    font: { size: 14 }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${Math.round(context.raw)} km/h`;
                        }
                    }
                }
            },
            scales: {
                r: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return Math.round(value) + ' km/h';
                        }
                    }
                }
            }
        }
    });
}

// Vergleichs-Sektorzeiten-Verlauf-Chart
function createComparisonSectorProgressChart(team1Data, team2Data, stnr1, teamName1, stnr2, teamName2) {
    const ctx = document.getElementById('sectorProgressChart').getContext('2d');
    
    if (sectorCharts.progress) {
        sectorCharts.progress.destroy();
    }
    
    // Erstelle Verlaufs-Daten für jeden Sektor für beide Teams
    const sectors = ['SEKTOR1_ZEIT', 'SEKTOR2_ZEIT', 'SEKTOR3_ZEIT', 'SEKTOR4_ZEIT', 'SEKTOR5_ZEIT'];
    const team1Colors = ['#e10600', '#059669', '#7c3aed', '#db2777', '#ea580c'];
    const team2Colors = ['#ef4444', '#10b981', '#8b5cf6', '#ec4899', '#f97316'];
    
    const datasets = [];
    
    // Team 1 Datasets
    sectors.forEach((sector, index) => {
        const sectorData = team1Data
            .map((row) => {
                const time = parseTimeToSeconds(row[sector]);
                const lapNumber = parseInt(row.RUNDE_NR);
                return (time > 0 && !isNaN(lapNumber)) ? { x: lapNumber, y: time, row } : null;
            })
            .filter(point => point !== null);
        
        // Entferne Duplikate
        const uniquePoints = {};
        sectorData.forEach(point => {
            if (!uniquePoints[point.x] || point.y < uniquePoints[point.x].y) {
                uniquePoints[point.x] = { x: point.x, y: point.y };
            }
        });
        
        const finalData = Object.values(uniquePoints).sort((a, b) => a.x - b.x);
        
        datasets.push({
            label: `${stnr1}-${teamName1} S${index + 1}`,
            data: finalData,
            borderColor: team1Colors[index],
            backgroundColor: team1Colors[index] + '20',
            borderWidth: 2,
            fill: false,
            tension: 0.1,
            borderDash: []
        });
    });
    
    // Team 2 Datasets
    sectors.forEach((sector, index) => {
        const sectorData = team2Data
            .map((row) => {
                const time = parseTimeToSeconds(row[sector]);
                const lapNumber = parseInt(row.RUNDE_NR);
                return (time > 0 && !isNaN(lapNumber)) ? { x: lapNumber, y: time, row } : null;
            })
            .filter(point => point !== null);
        
        // Entferne Duplikate
        const uniquePoints = {};
        sectorData.forEach(point => {
            if (!uniquePoints[point.x] || point.y < uniquePoints[point.x].y) {
                uniquePoints[point.x] = { x: point.x, y: point.y };
            }
        });
        
        const finalData = Object.values(uniquePoints).sort((a, b) => a.x - b.x);
        
        datasets.push({
            label: `${stnr2}-${teamName2} S${index + 1}`,
            data: finalData,
            borderColor: team2Colors[index],
            backgroundColor: team2Colors[index] + '20',
            borderWidth: 2,
            fill: false,
            tension: 0.1,
            borderDash: [5, 5] // Gestrichelte Linie für Team 2
        });
    });
    
    sectorCharts.progress = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: `Sektorzeiten Vergleich: ${stnr1}-${teamName1} vs ${stnr2}-${teamName2}`,
                    font: { size: 14 }
                },
                tooltip: {
                    callbacks: {
                        title: function(context) {
                            return `Runde ${context[0].parsed.x}`;
                        },
                        label: function(context) {
                            return `${context.dataset.label}: ${formatTime(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: { display: true, text: 'Runde' }
                },
                y: {
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    },
                    title: { display: true, text: 'Sektorzeit' }
                }
            }
        }
    });
}

// Team-Informationen anzeigen
function updateTeamInfo(teamData) {
    const driverList = document.getElementById('driverList');
    driverList.innerHTML = '';
    
    // Sammle alle Fahrer
    const drivers = new Set();
    
    teamData.forEach(row => {
        for (let i = 1; i <= 8; i++) {
            const name = row[`FAHRER${i}_NAME`];
            const vorname = row[`FAHRER${i}_VORNAME`];
            if (name && name.trim() !== '') {
                const fullName = `${vorname || ''} ${name}`.trim();
                drivers.add(fullName);
            }
        }
    });
    
    // Zeige Fahrer an
    Array.from(drivers).forEach(driver => {
        const driverCard = document.createElement('div');
        driverCard.className = 'driver-card';
        driverCard.innerHTML = `<strong>${driver}</strong>`;
        driverList.appendChild(driverCard);
    });
}

function updateOverviewStats() {
    console.log('updateOverviewStats aufgerufen');
    console.log('lapTimesData.length:', lapTimesData.length);
    
    if (lapTimesData.length === 0) {
        console.log('Keine Lap Times Daten verfügbar - beende Funktion');
        return;
    }
    
    // Test: Schaue dir die ersten paar Zeilen genauer an
    console.log('Erste 3 Zeilen der lapTimesData:');
    for (let i = 0; i < Math.min(3, lapTimesData.length); i++) {
        console.log(`Zeile ${i}:`, lapTimesData[i]);
    }
    
    // Alle Team-Werte sammeln
    const allTeams = lapTimesData.map(row => row.TEAM);
    console.log('Alle Team-Werte (erste 10):', allTeams.slice(0, 10));
    
    // Unique Teams
    const teams = [...new Set(allTeams)].filter(team => team && team.trim() !== '');
    console.log('Gefilterte unique Teams:', teams.length, teams.slice(0, 5));
    
    document.getElementById('totalTeams').textContent = teams.length;
    document.getElementById('totalLaps').textContent = lapTimesData.length;
    
    // Beste Rundenzeit
    const bestLaps = lapTimesData
        .filter(row => row.RUNDENZEIT_SEKUNDEN && row.RUNDENZEIT_SEKUNDEN !== '')
        .map(row => parseFloat(row.RUNDENZEIT_SEKUNDEN.replace(',', '.')))
        .filter(time => !isNaN(time) && time > 0);
    
    if (bestLaps.length > 0) {
        const bestTime = Math.min(...bestLaps);
        document.getElementById('bestLapTime').textContent = formatTime(bestTime);
    }
    
    // Höchstgeschwindigkeit aus Sektorzeiten
    if (sectorTimesData.length > 0) {
        const speeds = sectorTimesData
            .map(row => parseFloat(row.TOPSPEED_KMH))
            .filter(speed => !isNaN(speed) && speed > 0);
        
        if (speeds.length > 0) {
            const topSpeed = Math.max(...speeds);
            document.getElementById('topSpeed').textContent = `${topSpeed} km/h`;
        }
    }
}

function updateTeamSelectors() {
    if (lapTimesData.length === 0) return;
    
    const teams = [...new Set(lapTimesData.map(row => row.TEAM))].sort();
    const classes = [...new Set(lapTimesData.map(row => row.KLASSEKURZ).filter(c => c))].sort();
    
    console.log('Aktualisiere Selectors - Teams:', teams.length, 'Klassen:', classes.length);
    
    // Team selectors
    const selectors = ['teamSelector', 'sectorTeamSelector'];
    selectors.forEach(selectorId => {
        const selector = document.getElementById(selectorId);
        const currentValue = selector.value;
        
        // Clear and rebuild options
        selector.innerHTML = selectorId === 'sectorTeamSelector' ? '<option value="">Team auswählen</option>' : '<option value="">Alle Teams</option>';
        
        teams.forEach(team => {
            const option = document.createElement('option');
            option.value = team;
            option.textContent = team;
            if (team === currentValue) option.selected = true;
            selector.appendChild(option);
        });
    });
    
    // Class selector
    const classSelector = document.getElementById('classSelector');
    const currentClassValue = classSelector.value;
    classSelector.innerHTML = '<option value="">Alle Klassen</option>';
    
    classes.forEach(className => {
        const option = document.createElement('option');
        option.value = className;
        option.textContent = className;
        if (className === currentClassValue) option.selected = true;
        classSelector.appendChild(option);
    });
    
    // Add event listeners
    document.getElementById('teamSelector').addEventListener('change', updateLapTimesChart);
    document.getElementById('classSelector').addEventListener('change', updateLapTimesChart);
    document.getElementById('sectorTeamSelector').addEventListener('change', updateSectorCharts);
}

// Chart Functions
function updateOverviewChart() {
    console.log('updateOverviewChart aufgerufen');
    
    if (lapTimesData.length === 0) {
        console.log('Keine Daten für Overview Chart');
        return;
    }
    
    // Einfacher Test: Zeige alle Teams an, auch ohne Zeiten
    const allTeams = [...new Set(lapTimesData.map(row => row.TEAM))].filter(team => team && team.trim() !== '');
    console.log('Alle Teams für Chart:', allTeams.length, allTeams.slice(0, 5));
    
    // Wenn keine Teams gefunden werden, zeige eine einfache Nachricht
    if (allTeams.length === 0) {
        console.log('Keine Teams gefunden - erstelle Placeholder Chart');
        const ctx = document.getElementById('overviewChart').getContext('2d');
        
        if (charts.overview) {
            charts.overview.destroy();
        }
        
        charts.overview = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Daten werden geladen...'],
                datasets: [{
                    label: 'Anzahl Einträge',
                    data: [lapTimesData.length],
                    backgroundColor: 'rgba(225, 6, 0, 0.7)'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    title: {
                        display: true,
                        text: `${lapTimesData.length} Datenzeilen geladen`
                    }
                }
            }
        });
        return;
    }
    
    // Beste Rundenzeit pro Team
    const teamBestTimes = {};
    
    lapTimesData.forEach(row => {
        const team = row.TEAM;
        const timeStr = row.RUNDENZEIT_SEKUNDEN;
        
        if (!team || team.trim() === '') return;
        
        if (timeStr && timeStr !== '') {
            const time = parseFloat(timeStr.replace(',', '.'));
            if (!isNaN(time) && time > 0) {
                if (!teamBestTimes[team] || time < teamBestTimes[team]) {
                    teamBestTimes[team] = time;
                }
            }
        }
    });
    
    console.log('Teams mit Bestzeiten:', Object.keys(teamBestTimes).length);
    
    const sortedTeams = Object.entries(teamBestTimes)
        .sort(([,a], [,b]) => a - b)
        .slice(0, 15); // Top 15 Teams
    
    const ctx = document.getElementById('overviewChart').getContext('2d');
    
    if (charts.overview) {
        charts.overview.destroy();
    }
    
    charts.overview = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sortedTeams.map(([team]) => team.length > 25 ? team.substring(0, 25) + '...' : team),
            datasets: [{
                label: 'Beste Rundenzeit (Sekunden)',
                data: sortedTeams.map(([, time]) => time),
                backgroundColor: 'rgba(225, 6, 0, 0.7)',
                borderColor: 'rgba(225, 6, 0, 1)',
                borderWidth: 2,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: 'Top 15 Teams - Beste Rundenzeiten'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `Beste Zeit: ${formatTime(context.raw)}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    },
                    title: {
                        display: true,
                        text: 'Rundenzeit'
                    }
                },
                x: {
                    ticks: {
                        maxRotation: 45,
                        minRotation: 45
                    }
                }
            }
        }
    });
}

function updateLapTimesChart() {
    if (lapTimesData.length === 0) return;
    
    const selectedTeam = document.getElementById('teamSelector').value;
    const selectedClass = document.getElementById('classSelector').value;
    
    let filteredData = lapTimesData;
    
    if (selectedTeam) {
        filteredData = filteredData.filter(row => row.TEAM === selectedTeam);
    }
    
    if (selectedClass) {
        filteredData = filteredData.filter(row => row.KLASSEKURZ === selectedClass);
    }
    
    // Gruppiere nach Team
    const teamData = {};
    
    filteredData.forEach(row => {
        const team = row.TEAM;
        const lapNumber = parseInt(row.RUNDE);
        const timeStr = row.RUNDENZEIT_SEKUNDEN;
        
        // Skip leere Teams
        if (!team || team.trim() === '') return;
        
        if (timeStr && timeStr !== '' && !isNaN(lapNumber)) {
            const time = parseFloat(timeStr.replace(',', '.'));
            if (!isNaN(time) && time > 0) {
                if (!teamData[team]) {
                    teamData[team] = [];
                }
                teamData[team].push({ lap: lapNumber, time: time });
            }
        }
    });
    
    console.log('Teams im LapTimes Chart:', Object.keys(teamData).length);
    
    // Sortiere Daten pro Team nach Rundennummer
    Object.keys(teamData).forEach(team => {
        teamData[team].sort((a, b) => a.lap - b.lap);
    });
    
    const ctx = document.getElementById('lapTimesChart').getContext('2d');
    
    if (charts.laptimes) {
        charts.laptimes.destroy();
    }
    
    // Erstelle Datasets für jedes Team
    const datasets = Object.entries(teamData).slice(0, 10).map(([team, data], index) => {
        const colors = [
            'rgba(225, 6, 0, 0.8)', 'rgba(59, 130, 246, 0.8)', 'rgba(16, 185, 129, 0.8)',
            'rgba(245, 158, 11, 0.8)', 'rgba(139, 92, 246, 0.8)', 'rgba(236, 72, 153, 0.8)',
            'rgba(20, 184, 166, 0.8)', 'rgba(251, 113, 133, 0.8)', 'rgba(34, 197, 94, 0.8)',
            'rgba(168, 85, 247, 0.8)'
        ];
        
        return {
            label: team.length > 30 ? team.substring(0, 30) + '...' : team,
            data: data.map(d => ({ x: d.lap, y: d.time })),
            borderColor: colors[index % colors.length],
            backgroundColor: colors[index % colors.length].replace('0.8', '0.1'),
            borderWidth: 2,
            fill: false,
            tension: 0.1,
            pointRadius: 4,
            pointHoverRadius: 6
        };
    });
    
    charts.laptimes = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: selectedTeam ? `Rundenzeiten: ${selectedTeam}` : 'Rundenzeiten Vergleich'
                },
                tooltip: {
                    callbacks: {
                        title: function(context) {
                            return `Runde ${context[0].parsed.x}`;
                        },
                        label: function(context) {
                            return `${context.dataset.label}: ${formatTime(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: {
                        display: true,
                        text: 'Rundennummer'
                    }
                },
                y: {
                    beginAtZero: false,
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    },
                    title: {
                        display: true,
                        text: 'Rundenzeit'
                    }
                }
            },
            interaction: {
                intersect: false,
                mode: 'index'
            }
        }
    });
}

function updateSectorAnalysis() {
    updateSectorCharts();
}

function updateSectorCharts() {
    if (sectorTimesData.length === 0) return;
    
    const selectedTeam = document.getElementById('sectorTeamSelector').value;
    if (!selectedTeam) return;
    
    const teamData = sectorTimesData.filter(row => row.TEAM === selectedTeam);
    if (teamData.length === 0) return;
    
    // Sektorzeiten Chart
    updateSectorTimesChart(teamData);
    
    // Geschwindigkeiten Chart  
    updateSectorSpeedsChart(teamData);
}

function updateSectorTimesChart(teamData) {
    const ctx = document.getElementById('sectorTimesChart').getContext('2d');
    
    if (charts.sectorTimes) {
        charts.sectorTimes.destroy();
    }
    
    // Extrahiere Sektorzeiten für alle Runden
    const sectors = ['SEKTOR1_ZEIT', 'SEKTOR2_ZEIT', 'SEKTOR3_ZEIT', 'SEKTOR4_ZEIT', 'SEKTOR5_ZEIT'];
    const sectorLabels = ['Sektor 1', 'Sektor 2', 'Sektor 3', 'Sektor 4', 'Sektor 5'];
    
    const datasets = [];
    
    // Durchschnittliche Sektorzeiten
    const avgTimes = sectors.map(sector => {
        const times = teamData
            .map(row => parseTimeToSeconds(row[sector]))
            .filter(time => time > 0);
        
        return times.length > 0 ? times.reduce((a, b) => a + b) / times.length : 0;
    });
    
    datasets.push({
        label: 'Durchschnitt',
        data: avgTimes,
        backgroundColor: 'rgba(225, 6, 0, 0.6)',
        borderColor: 'rgba(225, 6, 0, 1)',
        borderWidth: 2
    });
    
    // Beste Sektorzeiten
    const bestTimes = sectors.map(sector => {
        const times = teamData
            .map(row => parseTimeToSeconds(row[sector]))
            .filter(time => time > 0);
        
        return times.length > 0 ? Math.min(...times) : 0;
    });
    
    datasets.push({
        label: 'Beste Zeit',
        data: bestTimes,
        backgroundColor: 'rgba(16, 185, 129, 0.6)',
        borderColor: 'rgba(16, 185, 129, 1)',
        borderWidth: 2
    });
    
    charts.sectorTimes = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sectorLabels,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: 'Sektorzeiten Analyse'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${formatTime(context.raw)}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    },
                    title: {
                        display: true,
                        text: 'Zeit (Sekunden)'
                    }
                }
            }
        }
    });
}

function updateSectorSpeedsChart(teamData) {
    const ctx = document.getElementById('sectorSpeedsChart').getContext('2d');
    
    if (charts.sectorSpeeds) {
        charts.sectorSpeeds.destroy();
    }
    
    // Extrahiere Geschwindigkeiten
    const speedFields = ['SEKTOR1_KMH', 'SEKTOR2_KMH', 'SEKTOR3_KMH', 'SEKTOR4_KMH', 'SEKTOR5_KMH', 'TOPSPEED_KMH'];
    const speedLabels = ['Sektor 1', 'Sektor 2', 'Sektor 3', 'Sektor 4', 'Sektor 5', 'Topspeed'];
    
    const avgSpeeds = speedFields.map(field => {
        const speeds = teamData
            .map(row => parseFloat(row[field]))
            .filter(speed => !isNaN(speed) && speed > 0);
        
        return speeds.length > 0 ? speeds.reduce((a, b) => a + b) / speeds.length : 0;
    });
    
    const maxSpeeds = speedFields.map(field => {
        const speeds = teamData
            .map(row => parseFloat(row[field]))
            .filter(speed => !isNaN(speed) && speed > 0);
        
        return speeds.length > 0 ? Math.max(...speeds) : 0;
    });
    
    charts.sectorSpeeds = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: speedLabels,
            datasets: [{
                label: 'Durchschnittsgeschwindigkeit',
                data: avgSpeeds,
                backgroundColor: 'rgba(225, 6, 0, 0.2)',
                borderColor: 'rgba(225, 6, 0, 1)',
                borderWidth: 2,
                pointRadius: 4
            }, {
                label: 'Maximalgeschwindigkeit',
                data: maxSpeeds,
                backgroundColor: 'rgba(16, 185, 129, 0.2)',
                borderColor: 'rgba(16, 185, 129, 1)',
                borderWidth: 2,
                pointRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: 'Geschwindigkeitsanalyse'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${Math.round(context.raw)} km/h`;
                        }
                    }
                }
            },
            scales: {
                r: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return Math.round(value) + ' km/h';
                        }
                    }
                }
            }
        }
    });
}

function updateTeamsView() {
    const teamGrid = document.getElementById('teamGrid');
    teamGrid.innerHTML = '';
    
    // Debug: Zeige alle verfügbaren Teams
    const allTeams = lapTimesData.map(row => row.TEAM);
    console.log('Alle Team-Einträge:', allTeams.slice(0, 20));
    
    // Gruppiere Daten nach Teams
    const teamStats = {};
    
    lapTimesData.forEach((row, index) => {
        const team = row.TEAM;
        const timeStr = row.RUNDENZEIT_SEKUNDEN;
        
        // Skip leere Teams
        if (!team || team.trim() === '') {
            if (index < 10) console.log(`Skipped row ${index}: empty team`);
            return;
        }
        
        if (!teamStats[team]) {
            teamStats[team] = {
                name: team,
                laps: 0,
                bestTime: null,
                totalTime: 0,
                vehicle: row.FAHRZEUG || 'Unbekannt',
                class: row.KLASSEKURZ || 'Unbekannt',
                drivers: []
            };
            
            // Sammle einzigartige Fahrer
            const driverSet = new Set();
            for (let i = 1; i <= 8; i++) {
                const name = row[`FAHRER${i}_NAME`];
                const vorname = row[`FAHRER${i}_VORNAME`];
                if (name && name.trim() !== '') {
                    const fullName = `${vorname || ''} ${name}`.trim();
                    if (fullName !== name) { // Avoid duplicate if vorname is empty
                        driverSet.add(fullName);
                    }
                }
            }
            teamStats[team].drivers = Array.from(driverSet);
        }
        
        teamStats[team].laps++;
        
        if (timeStr && timeStr !== '') {
            const time = parseFloat(timeStr.replace(',', '.'));
            if (!isNaN(time) && time > 0) {
                if (!teamStats[team].bestTime || time < teamStats[team].bestTime) {
                    teamStats[team].bestTime = time;
                }
                teamStats[team].totalTime += time;
            }
        }
    });
    
    console.log('Team-Statistiken erstellt:', Object.keys(teamStats).length, 'Teams');
    
    // Sortiere Teams nach bester Rundenzeit
    const sortedTeams = Object.values(teamStats)
        .filter(team => team.bestTime !== null)
        .sort((a, b) => a.bestTime - b.bestTime);
    
    sortedTeams.forEach((team, index) => {
        const teamCard = document.createElement('div');
        teamCard.className = 'team-card';
        
        const avgTime = team.totalTime / team.laps;
        
        teamCard.innerHTML = `
            <h4>#${index + 1} ${team.name}</h4>
            <div class="team-info">
                <div><strong>Fahrzeug:</strong> ${team.vehicle}</div>
                <div><strong>Klasse:</strong> ${team.class}</div>
                <div><strong>Runden:</strong> ${team.laps}</div>
                <div><strong>Beste Zeit:</strong> ${formatTime(team.bestTime)}</div>
                <div><strong>Ø Zeit:</strong> ${formatTime(avgTime)}</div>
                <div><strong>Fahrer:</strong> ${team.drivers.slice(0, 2).join(', ')}${team.drivers.length > 2 ? '...' : ''}</div>
            </div>
        `;
        
        teamGrid.appendChild(teamCard);
    });
}

function updateChartsForTab(tabName) {
    switch (tabName) {
        case 'overview':
            if (lapTimesData.length > 0) {
                updateOverviewChart();
            }
            break;
        case 'laptimes':
            if (lapTimesData.length > 0) {
                updateLapTimesChart();
            }
            break;
        case 'sectors':
            if (sectorTimesData.length > 0) {
                updateSectorCharts();
            }
            break;
        case 'teams':
            if (lapTimesData.length > 0) {
                updateTeamsView();
            }
            break;
    }
}

// Helper function to parse time strings to seconds
function parseTimeToSeconds(timeStr) {
    if (!timeStr || timeStr === '' || timeStr === 'N') return 0;
    
    // Format: M:SS.mmm
    const parts = timeStr.split(':');
    if (parts.length === 2) {
        const minutes = parseInt(parts[0]);
        const seconds = parseFloat(parts[1].replace(',', '.'));
        return minutes * 60 + seconds;
    }
    
    // Falls nur Sekunden
    const seconds = parseFloat(timeStr.replace(',', '.'));
    return isNaN(seconds) ? 0 : seconds;
}

// Sektorzeiten View aktualisieren
function updateSectorView() {
    console.log('updateSectorView aufgerufen, Daten:', sectorTimesData.length);
    
    if (sectorTimesData.length > 0) {
        document.getElementById('sectorMessage').style.display = 'none';
        document.getElementById('sectorCharts').style.display = 'block';
        
        console.log('Sektorzeiten-Charts werden angezeigt');
        
        // Wenn bereits ein Team ausgewählt ist, erstelle sofort Charts
        const selectedTeam = document.getElementById('mainTeamSelector').value;
        if (selectedTeam) {
            console.log('Team bereits ausgewählt, erstelle Charts für:', selectedTeam);
            updateSectorCharts(selectedTeam);
        }
    } else {
        console.log('Keine Sektorzeiten-Daten verfügbar');
    }
}

// Sektor Charts aktualisieren falls Team ausgewählt
function updateSectorChartsIfNeeded() {
    const selectedTeam = document.getElementById('mainTeamSelector').value;
    if (selectedTeam && sectorTimesData.length > 0) {
        updateSectorCharts(selectedTeam);
    }
}

// Sektorzeiten Charts erstellen
function updateSectorCharts(teamKey) {
    console.log('updateSectorCharts aufgerufen für Team-Key:', teamKey);
    console.log('Sektorzeiten Daten verfügbar:', sectorTimesData.length);
    
    if (sectorTimesData.length > 0) {
        console.log('Verfügbare Spalten in Sektorzeiten:', Object.keys(sectorTimesData[0]));
        console.log('Erste Sektorzeiten-Zeile:', sectorTimesData[0]);
    }
    
    // Parse teamKey (Format: "STNR_TEAMNAME")
    const [stnr, ...teamNameParts] = teamKey.split('_');
    const teamName = teamNameParts.join('_');
    
    // Prüfe verschiedene mögliche Team-Spalten für Sektorzeiten
    let teamColumn = 'BEWERBER';
    const possibleColumns = ['BEWERBER', 'TEAM', 'Team'];
    
    for (let col of possibleColumns) {
        if (sectorTimesData.length > 0 && sectorTimesData[0][col] !== undefined) {
            teamColumn = col;
            console.log('Verwende Team-Spalte für Sektorzeiten:', col);
            break;
        }
    }
    
    // Filtere basierend auf STNR UND Teamname (konvertiere zu Strings für Vergleich)
    const teamSectorData = sectorTimesData.filter(row => 
        String(row.STNR) === String(stnr) && row[teamColumn] === teamName
    );
    
    console.log(`Team-Filter Ergebnis: ${teamSectorData.length} Einträge für Team "${stnr} - ${teamName}" in Spalte "${teamColumn}"`);
    
    if (teamSectorData.length === 0) {
        console.log('Keine Sektorzeiten für Team', stnr, '-', teamName);
        console.log('Verfügbare Teams in Sektorzeiten:', [...new Set(sectorTimesData.map(row => `${row.STNR} - ${row[teamColumn]}`))].slice(0, 5));
        return;
    }
    
    console.log(`Erstelle Sektor-Charts für ${stnr} - ${teamName} mit ${teamSectorData.length} Einträgen`);
    
    createSectorTimesChart(teamSectorData);
    createSectorSpeedsChart(teamSectorData);
    createSectorProgressChart(teamSectorData);
}

// Sektorzeiten Übersicht Chart
function createSectorTimesChart(teamData) {
    const ctx = document.getElementById('sectorTimesChart').getContext('2d');
    
    if (sectorCharts.times) {
        sectorCharts.times.destroy();
    }
    
    // Sammle Sektorzeiten (SEKTOR1_ZEIT bis SEKTOR5_ZEIT)
    const sectors = ['SEKTOR1_ZEIT', 'SEKTOR2_ZEIT', 'SEKTOR3_ZEIT', 'SEKTOR4_ZEIT', 'SEKTOR5_ZEIT'];
    const sectorLabels = ['Sektor 1', 'Sektor 2', 'Sektor 3', 'Sektor 4', 'Sektor 5'];
    
    const avgTimes = sectors.map(sector => {
        const times = teamData
            .map(row => parseTimeToSeconds(row[sector]))
            .filter(time => time > 0);
        return times.length > 0 ? times.reduce((a, b) => a + b) / times.length : 0;
    });
    
    const bestTimes = sectors.map(sector => {
        const times = teamData
            .map(row => parseTimeToSeconds(row[sector]))
            .filter(time => time > 0);
        return times.length > 0 ? Math.min(...times) : 0;
    });
    
    sectorCharts.times = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sectorLabels,
            datasets: [{
                label: 'Durchschnitt',
                data: avgTimes,
                backgroundColor: 'rgba(225, 6, 0, 0.6)',
                borderColor: 'rgba(225, 6, 0, 1)',
                borderWidth: 2
            }, {
                label: 'Beste Zeit',
                data: bestTimes,
                backgroundColor: 'rgba(16, 185, 129, 0.6)',
                borderColor: 'rgba(16, 185, 129, 1)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${formatTime(context.raw)}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    }
                }
            }
        }
    });
}

// Geschwindigkeiten Chart
function createSectorSpeedsChart(teamData) {
    const ctx = document.getElementById('sectorSpeedsChart').getContext('2d');
    
    if (sectorCharts.speeds) {
        sectorCharts.speeds.destroy();
    }
    
    const speedFields = ['SEKTOR1_KMH', 'SEKTOR2_KMH', 'SEKTOR3_KMH', 'SEKTOR4_KMH', 'SEKTOR5_KMH', 'TOPSPEED_KMH'];
    const speedLabels = ['Sektor 1', 'Sektor 2', 'Sektor 3', 'Sektor 4', 'Sektor 5', 'Topspeed'];
    
    const avgSpeeds = speedFields.map(field => {
        const speeds = teamData
            .map(row => parseFloat(row[field]))
            .filter(speed => !isNaN(speed) && speed > 0);
        return speeds.length > 0 ? speeds.reduce((a, b) => a + b) / speeds.length : 0;
    });
    
    const maxSpeeds = speedFields.map(field => {
        const speeds = teamData
            .map(row => parseFloat(row[field]))
            .filter(speed => !isNaN(speed) && speed > 0);
        return speeds.length > 0 ? Math.max(...speeds) : 0;
    });
    
    sectorCharts.speeds = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: speedLabels,
            datasets: [{
                label: 'Durchschnitt',
                data: avgSpeeds,
                backgroundColor: 'rgba(225, 6, 0, 0.2)',
                borderColor: 'rgba(225, 6, 0, 1)',
                borderWidth: 2
            }, {
                label: 'Maximum',
                data: maxSpeeds,
                backgroundColor: 'rgba(16, 185, 129, 0.2)',
                borderColor: 'rgba(16, 185, 129, 1)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${Math.round(context.raw)} km/h`;
                        }
                    }
                }
            }
        }
    });
}

// Sektorzeiten Verlauf Chart
function createSectorProgressChart(teamData) {
    const ctx = document.getElementById('sectorProgressChart').getContext('2d');
    
    if (sectorCharts.progress) {
        sectorCharts.progress.destroy();
    }
    
    // Erstelle Verlaufs-Daten für jeden Sektor
    const sectors = ['SEKTOR1_ZEIT', 'SEKTOR2_ZEIT', 'SEKTOR3_ZEIT', 'SEKTOR4_ZEIT', 'SEKTOR5_ZEIT'];
    const colors = ['#e10600', '#059669', '#7c3aed', '#db2777', '#ea580c'];
    
    const datasets = sectors.map((sector, index) => {
        // Sammle alle gültigen Datenpunkte
        const allPoints = teamData
            .map((row) => {
                const time = parseTimeToSeconds(row[sector]);
                const lapNumber = parseInt(row.RUNDE_NR);
                return (time > 0 && !isNaN(lapNumber)) ? { x: lapNumber, y: time, row } : null;
            })
            .filter(point => point !== null);
        
        // Gruppiere nach Rundennummer und nimm den besten (schnellsten) Wert pro Runde
        const uniquePoints = {};
        allPoints.forEach(point => {
            if (!uniquePoints[point.x] || point.y < uniquePoints[point.x].y) {
                uniquePoints[point.x] = { x: point.x, y: point.y };
            }
        });
        
        const sectorData = Object.values(uniquePoints).sort((a, b) => a.x - b.x);
        
        return {
            label: `Sektor ${index + 1}`,
            data: sectorData,
            borderColor: colors[index],
            backgroundColor: colors[index] + '20',
            borderWidth: 2,
            fill: false,
            tension: 0.1
        };
    });
    
    sectorCharts.progress = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                tooltip: {
                    callbacks: {
                        title: function(context) {
                            return `Runde ${context[0].parsed.x}`;
                        },
                        label: function(context) {
                            return `${context.dataset.label}: ${formatTime(context.parsed.y)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: { display: true, text: 'Runde' }
                },
                y: {
                    ticks: {
                        callback: function(value) {
                            return formatTime(value);
                        }
                    },
                    title: { display: true, text: 'Sektorzeit' }
                }
            }
        }
    });
}

// Helper function to parse time strings to seconds
function parseTimeToSeconds(timeStr) {
    if (!timeStr || timeStr === '' || timeStr === 'N') return 0;
    
    // Format: M:SS.mmm
    const parts = timeStr.split(':');
    if (parts.length === 2) {
        const minutes = parseInt(parts[0]);
        const seconds = parseFloat(parts[1].replace(',', '.'));
        return minutes * 60 + seconds;
    }
    
    // Falls nur Sekunden
    const seconds = parseFloat(timeStr.replace(',', '.'));
    return isNaN(seconds) ? 0 : seconds;
}

// Initialize page
document.addEventListener('DOMContentLoaded', function() {
    console.log('NLS Team Dashboard mit Tabs initialisiert');
    hideTeamData(); // Placeholder anzeigen
});