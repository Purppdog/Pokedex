// app.js

const generaciones = {
    1: { offset: 0, limit: 151 },
    2: { offset: 151, limit: 100 },
    3: { offset: 251, limit: 135 },
    4: { offset: 386, limit: 107 },
    5: { offset: 493, limit: 156 },
    6: { offset: 649, limit: 72 },
    7: { offset: 721, limit: 88 },
    8: { offset: 809, limit: 96 },
    9: { offset: 905, limit: 120 }
};

const regionsGrid = document.getElementById('regions-grid');
const pokemonContainer = document.getElementById('pokemon-container');
const modal = document.getElementById('pokemon-modal');
const headerSubtitle = document.getElementById('header-subtitle'); 

// ⚡ SISTEMA DE CACHÉ
const cacheRegiones = {};

// Variables globales para filtros, audio y estado Shiny
let listaPokemonActual = [];
let totalPokemonRegion = 0;
let regionActual = '';
let currentCryAudio = null;
let currentPokemonData = null; 
let isShinyView = false; 

// 1. EVENTOS DEL MENÚ PRINCIPAL
document.querySelectorAll('.region-card').forEach(card => {
    card.addEventListener('click', () => {
        const genId = card.getAttribute('data-generation');
        const regionName = card.querySelector('span').innerText;
        cargarPokemon(genId, regionName);
    });
});

// 2. OBTENER DATOS DE LA API (CON CACHÉ)
async function cargarPokemon(genId, regionName) {
    regionsGrid.style.display = 'none';
    pokemonContainer.style.display = 'block';
    
    headerSubtitle.innerText = `¡Bienvenido a la región ${regionName.toUpperCase()}!`;
    headerSubtitle.classList.add('region-welcome-text');

    // ⚡ MAGIA DEL CACHÉ: Si ya visitamos esta región, la cargamos de la memoria al instante
    if (cacheRegiones[genId]) {
        pokemonContainer.innerHTML = `<h2 class="loading-text">Cargando ${regionName} desde la memoria local ⚡...</h2>`;
        setTimeout(() => {
            listaPokemonActual = cacheRegiones[genId].datos;
            totalPokemonRegion = cacheRegiones[genId].total;
            regionActual = regionName;
            construirInterfazRegion(regionName);
            aplicarFiltros();
        }, 200); // Pequeño retraso visual para la transición
        return;
    }

    // Si no está en caché, descargamos desde internet
    pokemonContainer.innerHTML = `<h2 class="loading-text">Viajando a ${regionName}... Descargando datos de la API...</h2>`;
    
    const { offset, limit } = generaciones[genId];
    const minId = offset + 1;
    const maxId = offset + limit;
    
    try {
        const respuesta = await fetch(`https://pokeapi.co/api/v2/pokemon?limit=${limit}&offset=${offset}`);
        const datos = await respuesta.json();

        const promesasEspecies = datos.results.map(pokemon => {
            const id = pokemon.url.split('/')[6];
            return fetch(`https://pokeapi.co/api/v2/pokemon-species/${id}`).then(res => res.json());
        });
        const especies = await Promise.all(promesasEspecies);

        const especiesBase = especies.filter(especie => {
            if (!especie.evolves_from_species) return true;
            const preEvoId = parseInt(especie.evolves_from_species.url.split('/')[6]);
            if (preEvoId < minId || preEvoId > maxId) return true;
            return false;
        });

        const promesasDetalles = especiesBase.map(especie => 
            fetch(`https://pokeapi.co/api/v2/pokemon/${especie.id}`).then(res => res.json())
        );
        const detallesPokemon = await Promise.all(promesasDetalles);

        // ⚡ GUARDAMOS EN EL CACHÉ PARA LA PRÓXIMA VEZ
        cacheRegiones[genId] = { datos: detallesPokemon, total: limit };

        listaPokemonActual = detallesPokemon;
        totalPokemonRegion = limit;
        regionActual = regionName;

        construirInterfazRegion(regionName);
        aplicarFiltros();

    } catch (error) {
        console.error(error);
        pokemonContainer.innerHTML = `<h2>Error de conexión.</h2><button class="btn-back" onclick="volverInicio()">Volver</button>`;
    }
}

// 3. CONSTRUIR INTERFAZ DE FILTROS
function construirInterfazRegion(regionName) {
    pokemonContainer.innerHTML = `
        <div class="header-region">
            <button class="btn-back" onclick="volverInicio()">⬅ Volver a Regiones</button>
            <h2>Pokédex de ${regionName.toUpperCase()}</h2>
        </div>
        
        <div class="filtros-container">
            <input type="text" id="buscador" placeholder="Busca un Pokémon..." onkeyup="aplicarFiltros()">
            <select id="filtro-tipo" onchange="aplicarFiltros()">
                <option value="todos">Todos los Tipos</option>
                <option value="normal">Normal</option><option value="fire">Fuego</option>
                <option value="water">Agua</option><option value="grass">Planta</option>
                <option value="electric">Eléctrico</option><option value="ice">Hielo</option>
                <option value="fighting">Lucha</option><option value="poison">Veneno</option>
                <option value="ground">Tierra</option><option value="flying">Volador</option>
                <option value="psychic">Psíquico</option><option value="bug">Bicho</option>
                <option value="rock">Roca</option><option value="ghost">Fantasma</option>
                <option value="dragon">Dragón</option><option value="dark">Siniestro</option>
                <option value="steel">Acero</option><option value="fairy">Hada</option>
            </select>
            <select id="filtro-tamano" onchange="aplicarFiltros()">
                <option value="todos">Todas las Tallas</option>
                <option value="xxs">XXS (< 0.3m)</option>
                <option value="xs">XS (0.3m - 0.5m)</option>
                <option value="s">S (0.6m - 1.0m)</option>
                <option value="m">M (1.1m - 1.6m)</option>
                <option value="l">L (1.7m - 2.5m)</option>
                <option value="xl">XL (2.6m - 5.0m)</option>
                <option value="xxl">XXL (> 5.0m)</option>
            </select>
        </div>

        <div id="cuadricula-pokemon" class="pokemon-grid"></div>
        <div id="estadisticas-region"></div>
    `;
}

// 4. LÓGICA DE FILTRADO
window.aplicarFiltros = function() {
    const textoBusqueda = document.getElementById('buscador').value.toLowerCase();
    const tipoSeleccionado = document.getElementById('filtro-tipo').value;
    const tamanoSeleccionado = document.getElementById('filtro-tamano').value;

    const listaFiltrada = listaPokemonActual.filter(pokemon => {
        const coincideNombre = pokemon.name.toLowerCase().includes(textoBusqueda);
        const coincideTipo = tipoSeleccionado === 'todos' || pokemon.types.some(t => t.type.name === tipoSeleccionado);
        
        const alturaMetros = pokemon.height / 10;
        let coincideTamano = true;
        
        if (tamanoSeleccionado === 'xxs') coincideTamano = alturaMetros < 0.3;
        else if (tamanoSeleccionado === 'xs') coincideTamano = alturaMetros >= 0.3 && alturaMetros <= 0.5;
        else if (tamanoSeleccionado === 's') coincideTamano = alturaMetros > 0.5 && alturaMetros <= 1.0;
        else if (tamanoSeleccionado === 'm') coincideTamano = alturaMetros > 1.0 && alturaMetros <= 1.6;
        else if (tamanoSeleccionado === 'l') coincideTamano = alturaMetros > 1.6 && alturaMetros <= 2.5;
        else if (tamanoSeleccionado === 'xl') coincideTamano = alturaMetros > 2.5 && alturaMetros <= 5.0;
        else if (tamanoSeleccionado === 'xxl') coincideTamano = alturaMetros > 5.0;
        
        return coincideNombre && coincideTipo && coincideTamano;
    });

    renderizarTarjetas(listaFiltrada);
}

// 5. DIBUJAR TARJETAS
function renderizarTarjetas(lista) {
    const cuadricula = document.getElementById('cuadricula-pokemon');
    const estadisticas = document.getElementById('estadisticas-region');

    if (lista.length === 0) {
        cuadricula.innerHTML = `<h3 style="grid-column: 1 / -1; color: #888; margin-top: 40px;">No se encontraron Pokémon.</h3>`;
    } else {
        cuadricula.innerHTML = lista.map(pokemon => {
            const idFormateado = pokemon.id.toString().padStart(3, '0');
            const tiposHtml = pokemon.types.map(t => `<span class="type-badge ${t.type.name}">${t.type.name}</span>`).join('');
            const imagen = pokemon.sprites.other['official-artwork'].front_default || pokemon.sprites.front_default;

            return `
                <div class="poke-card" onclick="abrirModal(${pokemon.id})">
                    <div class="poke-id">#${idFormateado}</div>
                    <img src="${imagen}" loading="lazy" alt="${pokemon.name}">
                    <h3 class="poke-name">${pokemon.name}</h3>
                    <div class="poke-types">${tiposHtml}</div>
                </div>
            `;
        }).join('');
    }

    estadisticas.innerHTML = `
        <div class="stats-box">
            <h3>Estadísticas de ${regionActual}</h3>
            <p>Total Pokémon: <strong>${totalPokemonRegion}</strong> | Familias: <strong>${listaPokemonActual.length}</strong></p>
            <p>Mostrando filtro: <strong>${lista.length}</strong></p>
        </div>
    `;
}

window.volverInicio = function() {
    pokemonContainer.style.display = 'none';
    pokemonContainer.innerHTML = '';
    regionsGrid.style.display = 'grid';
    headerSubtitle.innerText = 'Selecciona una región para comenzar tu aventura';
    headerSubtitle.classList.remove('region-welcome-text');
    if (currentCryAudio) { currentCryAudio.pause(); currentCryAudio = null; }
}

// 6. LÓGICA DEL MODAL
window.abrirModal = async function(id) {
    document.querySelector('.modal-content').scrollTop = 0;
    
    isShinyView = false;
    currentPokemonData = null;
    document.getElementById('shiny-btn').classList.remove('active');
    
    modal.classList.remove('hidden');
    
    const tabsBody = document.getElementById('modal-body-content');
    Array.from(tabsBody.querySelectorAll('.tab-content')).forEach(tc => tc.innerHTML = '<h3>Cargando Pokédex...</h3>');
    switchTab(null, 'tab-info');

    if (currentCryAudio) { currentCryAudio.pause(); currentCryAudio = null; }

    try {
        const resPoke = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
        const pokemon = await resPoke.json();
        currentPokemonData = pokemon;

        const resEspecie = await fetch(pokemon.species.url);
        const especie = await resEspecie.json();

        // 6.1 LLENAR ENCABEZADO
        document.getElementById('modal-main-img').src = pokemon.sprites.other['official-artwork'].front_default;
        document.getElementById('modal-main-img').alt = pokemon.name;
        document.getElementById('modal-poke-name').innerText = pokemon.name;
        document.getElementById('modal-poke-physique').innerText = `Altura: ${pokemon.height / 10}m | Peso: ${pokemon.weight / 10}kg`;

        const cryUrl = especie.cries ? especie.cries.latest : pokemon.cries.latest;
        document.getElementById('modal-cry-container').innerHTML = cryUrl ? `
            <div class="modal-cry-player">
                <button id="play-cry-btn" onclick="reproducirGrito('${cryUrl}')">🔊 Grito</button>
                <input type="range" id="volume-control" min="0" max="1" step="0.1" value="0.5" onchange="window.adjustCryVolume(this.value)">
            </div>
            <audio id="poke-cry-audio"></audio>` : '';

        // 6.2 PESTAÑA 1: INFO
        const descripcionEs = especie.flavor_text_entries.find(entry => entry.language.name === 'es');
        const textoLimpio = descripcionEs ? descripcionEs.flavor_text.replace(/[\n\r\f]/g, ' ') : 'No hay descripción disponible en español.';
        
        let infoHtml = `<p class="pokemon-lore-text">${textoLimpio}</p><h3 class="section-title">Cadena Evolutiva</h3>`;

        const resCadena = await fetch(especie.evolution_chain.url);
        const cadena = await resCadena.json();
        let evoluciones = [];
        let eslabonActual = cadena.chain;
        do {
            const evoId = eslabonActual.species.url.split('/')[6]; 
            evoluciones.push({ id: evoId, name: eslabonActual.species.name, img: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${evoId}.png` });
            eslabonActual = eslabonActual.evolves_to[0]; 
        } while (eslabonActual && eslabonActual.hasOwnProperty('evolves_to'));

        infoHtml += evoluciones.length <= 1 
            ? `<p class="no-evolution">No tiene evoluciones.</p>`
            : `<div class="evolution-chain">` + evoluciones.map((evo, index) => `
                <div class="evo-step" onclick="abrirModal(${evo.id})" title="Ver detalles de ${evo.name}">
                    <img src="${evo.img}" alt="${evo.name}"><span>${evo.name}</span>
                </div>
                ${index < evoluciones.length - 1 ? '<div class="evo-arrow">➔</div>' : ''}
              `).join('') + `</div>`;
        document.getElementById('tab-info').innerHTML = infoHtml;

        // 6.3 PESTAÑA 2: COMBATE
        let combatHtml = `<h3 class="section-title">Habilidades</h3><div class="abilities-list">`;
        combatHtml += pokemon.abilities.map(a => 
            `<span class="ability-badge ${a.is_hidden ? 'hidden' : ''}" ${a.is_hidden ? 'title="Habilidad Oculta"' : ''}>${a.ability.name.replace('-', ' ')} ${a.is_hidden ? '👁️' : ''}</span>`
        ).join('') + `</div><div class="combat-stats-grid">`;

        const multiplicadores = {};
        ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"].forEach(t => multiplicadores[t] = 1);
        const promesasTipos = pokemon.types.map(t => fetch(t.type.url).then(res => res.json()));
        const datosTipos = await Promise.all(promesasTipos);
        datosTipos.forEach(dt => {
            dt.damage_relations.double_damage_from.forEach(d => multiplicadores[d.name] *= 2);
            dt.damage_relations.half_damage_from.forEach(d => multiplicadores[d.name] *= 0.5);
            dt.damage_relations.no_damage_from.forEach(d => multiplicadores[d.name] *= 0);
        });

        let debHtml = '', resHtml = '';
        for (const t in multiplicadores) {
            if (multiplicadores[t] > 1) debHtml += `<span class="type-badge ${t}">${t}</span>`;
            if (multiplicadores[t] < 1) resHtml += `<span class="type-badge ${t}">${t}</span>`;
        }
        combatHtml += `<div class="combat-column"><h4>Debilidades</h4><div class="type-badges-list">${debHtml || '<span class="type-badge normal">Ninguna</span>'}</div></div>
                       <div class="combat-column"><h4>Resistencias</h4><div class="type-badges-list">${resHtml || '<span class="type-badge normal">Ninguna</span>'}</div></div></div>`;
        document.getElementById('tab-combat').innerHTML = combatHtml;

        // 6.4 PESTAÑA 3: STATS
        const statsMap = {
            'hp': { name: 'HP', class: 'bar-hp' }, 'attack': { name: 'Ataque', class: 'bar-atk' },
            'defense': { name: 'Defensa', class: 'bar-def' }, 'special-attack': { name: 'Sp. Atk', class: 'bar-spatk' },
            'special-defense': { name: 'Sp. Def', class: 'bar-spdef' }, 'speed': { name: 'Velocid.', class: 'bar-spd' }
        };
        let statsHtml = `<h3 class="section-title">Estadísticas Base</h3><div class="stats-bars-wrapper">`;
        statsHtml += pokemon.stats.map(s => {
            const statInfo = statsMap[s.stat.name];
            const porcentaje = Math.max(5, (s.base_stat / 200) * 100);
            return `<div class="stat-row"><span class="stat-name">${statInfo.name}</span><span class="stat-value">${s.base_stat}</span>
                    <div class="stat-bar-bg"><div class="stat-bar-fill ${statInfo.class}" data-percentage="${porcentaje}%"></div></div></div>`;
        }).join('') + `</div>`;
        document.getElementById('tab-stats').innerHTML = statsHtml;
        setTimeout(animarBarrasStats, 100);

        // 6.5 PESTAÑA 4: MOVIMIENTOS (NUEVO)
        let movimientos = [];
        pokemon.moves.forEach(m => {
            // Buscamos si aprende el ataque por subir de nivel
            const levelUpDetail = m.version_group_details.find(d => d.move_learn_method.name === 'level-up');
            if (levelUpDetail) {
                movimientos.push({
                    name: m.move.name.replace('-', ' '),
                    level: levelUpDetail.level_learned_at
                });
            }
        });

        // Ordenamos los movimientos del nivel 1 hacia arriba
        movimientos.sort((a, b) => a.level - b.level);
        
        // Tomamos solo los primeros 16 movimientos para no saturar la pantalla
        const topMovimientos = movimientos.slice(0, 16);

        let movesHtml = `<h3 class="section-title">Movimientos por Nivel</h3>`;
        if (topMovimientos.length > 0) {
            movesHtml += `<ul class="moves-list">` + topMovimientos.map(m => `
                <li class="move-item">
                    <span class="move-name">${m.name}</span>
                    <span class="move-level">Nv. ${m.level}</span>
                </li>
            `).join('') + `</ul>`;
        } else {
            movesHtml += `<p class="no-evolution">No se encontraron movimientos por nivel.</p>`;
        }
        document.getElementById('tab-moves').innerHTML = movesHtml;

    } catch (error) {
        console.error(error);
        Array.from(tabsBody.querySelectorAll('.tab-content')).forEach(tc => tc.innerHTML = '<h3>Error al cargar Pokédex.</h3>');
    }
}

// 7. LÓGICA DE TABS
window.switchTab = function(evt, tabId) {
    document.querySelectorAll('.tab-content').forEach(tc => tc.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(tb => tb.classList.remove('active'));
    
    document.getElementById(tabId).classList.add('active');
    if(evt) evt.currentTarget.classList.add('active');
    else document.querySelector('.tab-btn').classList.add('active');

    if (tabId === 'tab-stats') reiniciarAnimacionBarras();
}

// 8. ANIMACIÓN BARRAS STATS
function animarBarrasStats() {
    document.querySelectorAll('#tab-stats .stat-bar-fill').forEach(fill => fill.style.width = fill.getAttribute('data-percentage'));
}
function reiniciarAnimacionBarras() {
    document.querySelectorAll('#tab-stats .stat-bar-fill').forEach(fill => fill.style.width = '0');
    setTimeout(animarBarrasStats, 50);
}

// 9. LÓGICA SHINY
window.toggleShiny = function() {
    if (!currentPokemonData) return;
    const imgElement = document.getElementById('modal-main-img');
    const shinyBtn = document.getElementById('shiny-btn');
    
    isShinyView = !isShinyView;
    if (isShinyView) {
        imgElement.src = currentPokemonData.sprites.other['official-artwork'].front_shiny || currentPokemonData.sprites.front_shiny;
        shinyBtn.classList.add('active'); shinyBtn.title = 'Ver versión Normal';
    } else {
        imgElement.src = currentPokemonData.sprites.other['official-artwork'].front_default;
        shinyBtn.classList.remove('active'); shinyBtn.title = 'Ver versión Shiny';
    }
    imgElement.style.animation = 'aparecerCascada 0.3s ease';
    setTimeout(() => imgElement.style.animation = '', 300);
}

// 10. AUDIO MODAL
window.reproducirGrito = function(url) {
    const audio = document.getElementById('poke-cry-audio');
    const playBtn = document.getElementById('play-cry-btn');
    if (currentCryAudio) currentCryAudio.pause();
    currentCryAudio = audio; audio.src = url; audio.volume = document.getElementById('volume-control').value; audio.play();
    playBtn.innerText = '🔊 ...'; playBtn.disabled = true;
    audio.onended = function() { playBtn.innerText = '🔊 Grito'; playBtn.disabled = false; currentCryAudio = null; };
};
window.adjustCryVolume = function(volume) { if (currentCryAudio) currentCryAudio.volume = volume; }
window.cerrarModal = function() { document.getElementById('pokemon-modal').classList.add('hidden'); if (currentCryAudio) { currentCryAudio.pause(); currentCryAudio = null; } }
window.onclick = function(event) { if (event.target == document.getElementById('pokemon-modal')) cerrarModal(); }