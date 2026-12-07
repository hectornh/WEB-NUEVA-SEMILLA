(() => {
'use strict';
const D = window.NuevaSemilla;
const main = document.querySelector('#main');
const nav = document.querySelector('#primary-navigation');
const menu = document.querySelector('.menu-toggle');
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const asset = path => escape(encodeURI(String(path).replace(/^assets\/((?:archivo-|persona-|portada-agroecologia)[^/]*|campo-luciana|luciana-sagripanti|webinar-nueva-semilla)\.(?:png|jpe?g)$/i,'assets/optimized/$1.webp')));
const newTabNotice='<span class="sr-only"> (se abre en otra pestaña)</span>';
const ext = (url,label,cls='text-link') => `<a class="${cls}" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}${newTabNotice} <span aria-hidden="true">↗</span></a>`;
const internal = (url,label,cls='text-link') => `<a class="${cls}" href="${escape(url)}">${escape(label)}</a>`;
const download = (file,label) => `<a class="text-link" href="${asset(file)}" download>${escape(label)} <span aria-hidden="true">↓</span></a>`;
const eyebrow = text => `<p class="eyebrow">${escape(text)}</p>`;
const menuBreaks = {
  'Qué es la Agroecología':['Qué es la','Agroecología'],
  'Historia del Grupo':['Historia del','Grupo'],
  'Emprendimientos & Participantes':['Emprendimientos &','Participantes'],
  'Contenido Mediático':['Contenido','Mediático'],
  '20 años Nueva Semilla':['20 años','Nueva Semilla'],
  'As. Permacultura y Biodinámica':['As. Permacultura y','Biodinámica'],
  'As. Transición y Regeneración':['As. Transición y','Regeneración'],
  'Experiencias & AgroTurismo':['Experiencias &','AgroTurismo'],
  'Tiendas Agroecológicas':['Tiendas','Agroecológicas']
};
const menuLabel = value => {
 const lines=menuBreaks[value];
 return lines?`<span class="menu-label">${escape(lines[0])}<br>${escape(lines[1])}</span>`:`<span class="menu-label">${escape(value)}</span>`;
};
const names = {'asesoramiento':'Asesoramiento profesional','propuestas':'Propuestas pedagógicas','gastronomia':'Productos y experiencias','mapa':'Mapa','quienes-somos':'Quiénes somos'};
const intros = {
  asesoramiento:['Saberes en común','El conocimiento nace de la experiencia y crece cuando se comparte. Encontrá el área que acompaña tu proyecto.'],
  propuestas:['Aprender en el encuentro','Conferencias, voluntariados y talleres para compartir saberes y acercarse a la vida del grupo.'],
  gastronomia:['Del campo a la mesa','Alimentos con origen, fitomedicina, personas que producen y experiencias para volver a encontrarnos alrededor de la mesa.'],
  mapa:['Un proyecto relacionado','ALdeA reúne experiencias de agricultura libre de agroquímicos del centro-sur de Córdoba. Su recorrido se vincula con personas y experiencias de Nueva Semilla.'],
  'quienes-somos':['Una historia compartida','Productores, familias y saberes que se encuentran para construir otras formas de habitar y producir.']
};
let routeCrumbs=[];
let mediaFilter='Todos';
function intro(section) {
  const [tag,description] = intros[section];
  const crumbs=[['Inicio','#inicio'],[names[section],'#'+section],...routeCrumbs];
  return `<div class="wrap page-intro"><nav class="breadcrumb" aria-label="Ubicación"><ol>${crumbs.map(([label,href],index)=>`<li>${index===crumbs.length-1?`<span aria-current="page">${escape(label)}</span>`:`<a href="${escape(href)}">${escape(label)}</a>`}</li>`).join('')}</ol></nav><div class="page-title-row"><div>${eyebrow(tag)}<h1>${escape(names[section])}</h1></div><p>${escape(description)}</p></div></div>`;
}
function subnav(items,base,active,cls='subnav',label='Secciones') {
  return `<nav class="${cls}" aria-label="${escape(label)}">${items.map(item=>`<a href="#${base}/${item.id}" ${item.id===active?'aria-current="page"':''}>${menuLabel(item.name)}${cls==='side-nav'?'<span aria-hidden="true">↗</span>':''}</a>`).join('')}</nav>`;
}
function personDetails(p) {
 return `<p>${escape(p.role)}</p>${placeDetails(p)}`;
}
function placeDetails(p, showUnknown = false) {
 const entries = [['Establecimiento', p.establishment], ['Ubicación', p.location || (showUnknown ? 'Por confirmar' : '')], ['Actividades', p.activities]].filter(([,value])=>value);
 return entries.length ? `<dl class="profile-facts">${entries.map(([label,value])=>`<div><dt>${label}:</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>` : '';
}
function personParticipants(id) {
 return D.participants.filter(participant=>(participant.people||[]).includes(id));
}
function portrait(p,decorative=false) {
 return p.photo?`<img class="portrait" src="${asset(p.photo)}" alt="${decorative?'':escape(p.name)}" title="${escape(p.credit)}" width="90" height="108" loading="lazy" decoding="async">`:`<div class="initials" aria-hidden="true">${escape(p.initials)}</div>`;
}
function people(ids, currentParticipant, headingLevel=3) {
  const heading=headingLevel===4?'h4':'h3';
  return `<div class="people-grid">${ids.filter(id=>D.people[id]).map(id=>{const p=D.people[id];const related=personParticipants(id).filter(participant=>participant.id!==currentParticipant);return `<article class="person">${portrait(p)}<div><${heading}>${escape(p.name)}</${heading}>${personDetails(p)}${related.length?`<div class="person-links">${related.map(participant=>internal('#quienes-somos/participantes/'+participant.id,participant.name)).join('')}</div>`:''}</div></article>`}).join('')}</div>`;
}
function productProfiles(item) {
 const ids=new Set(item.participants|| (item.participant?[item.participant]:[]));
 (item.people||[]).forEach(id=>personParticipants(id).forEach(participant=>ids.add(participant.id)));
 const related=D.participants.filter(participant=>ids.has(participant.id));
 return related.length?`<div class="producer-links"><h3>Perfiles relacionados</h3><div class="actions">${related.map(participant=>internal('#quienes-somos/participantes/'+participant.id,participant.name)).join('')}</div></div>`:'';
}
function participantLinks(p) {
 const internalLinks=(p.links||[]).map(([text,href])=>internal(href,text));
 const externalLinks=(p.externalLinks||[]).map(([text,key])=>ext(D.links[key]||key,text));
 return internalLinks.concat(externalLinks).join('');
}
function participantExternal(id) {
 const p=D.participants.find(x=>x.id===id);
 return p ? (p.externalLinks||[]).map(([text,key])=>ext(D.links[key]||key,text)).join('') : '';
}
function participantsIndex() {
 return `<section class="participant-index" aria-labelledby="participants-title"><div class="section-heading"><div>${eyebrow('Las personas y sus lugares')}<h2 id="participants-title">Quienes hacen Nueva Semilla.</h2></div><p>Conocé los establecimientos, las personas y las propuestas que reúne la red.</p></div><div class="participant-grid">${D.participants.map(participant=>{
  const members=(participant.people||[]).map(id=>D.people[id]).filter(Boolean);
  const photos=members.filter(person=>person.photo);
  const media=photos.length?photos.map(person=>portrait(person,true)).join(''):`<span class="initials" aria-hidden="true">${escape(participant.name.split(' ').slice(0,2).map(word=>word[0]).join(''))}</span>`;
  return `<article class="participant-card"><a class="participant-card-link" href="#quienes-somos/participantes/${escape(participant.id)}" aria-labelledby="participant-name-${escape(participant.id)}"><div class="participant-card-media">${media}</div><div class="participant-card-copy">${participant.location?eyebrow(participant.location):''}<h3 id="participant-name-${escape(participant.id)}">${escape(participant.name)}</h3><p>${escape(participant.description)}</p><p class="participant-meta">${members.map(person=>escape(person.name)).join(' · ')}</p><span class="text-link">Conocer la ficha</span></div></a></article>`;
 }).join('')}</div></section>`;
}
function home(){
 return `<section class="hero wrap" aria-labelledby="hero-title">
 <header class="hero-title"><p class="hero-location">Nueva Semilla, Córdoba</p><h1 id="hero-title">La tierra nos reúne.</h1></header>
 <figure class="hero-visual"><img class="hero-photo" src="${asset('assets/archivo-85.png')}" width="960" height="540" alt="Infancias explorando un cultivo: un recuerdo del archivo de Nueva Semilla" fetchpriority="high"><figcaption class="photo-credit">Encuentros entre generaciones. Archivo de Nueva Semilla.</figcaption></figure>
 <div class="hero-copy"><p class="lead">Una red de productores y familias que comparte saberes, alimentos y formas de habitar la tierra.</p><p>Desde 2006 nos encontramos en los campos de Córdoba para intercambiar semillas, conocer otras experiencias y acompañarnos en la producción agroecológica.</p><div class="actions">${internal('#quienes-somos/participantes','Conocer a quienes hacen la red','button')}${internal('#explorar','Explorar las propuestas')}</div><a class="hero-note" href="#quienes-somos/20-anos">2006–2026 · Veinte años de encuentros</a></div>
 </section>
 <section id="explorar" class="section wrap" aria-labelledby="explore-title"><div class="section-heading"><h2 id="explore-title">La red, en movimiento.</h2><p>Conocé las propuestas y los lugares donde el grupo comparte su experiencia.</p></div><div class="explore-grid">${[
 ['asesoramiento','Asesoramiento','Acompañamiento en producción, transición agroecológica y vida rural.','Ver especialidades'],
 ['propuestas','Propuestas pedagógicas','Conferencias, talleres y voluntariados para aprender en el encuentro.','Conocer las propuestas'],
 ['gastronomia','Productos y experiencias','Alimentos de la red y visitas a sus establecimientos.','Ver productos y visitas'],
 ['mapa','Territorios','El mapa ALdeA y su vínculo con experiencias de Nueva Semilla.','Conocer el mapa'],
 ['quienes-somos','Quiénes somos','Los participantes, nuestra historia y los materiales del grupo.','Recorrer la historia']
 ].map(([id,name,desc,action])=>`<a class="explore-card" href="#${id}"><h3>${name}</h3><p>${desc}</p><span class="explore-card-label">${action}</span></a>`).join('')}</div></section>
 <section class="section community-section" aria-labelledby="community-title"><div class="wrap community-inner"><figure><img class="community-image" src="${asset('assets/archivo-15.png')}" width="960" height="540" alt="Un encuentro entre generaciones, en el archivo de Nueva Semilla" loading="lazy"><figcaption class="photo-credit">Memoria compartida. Archivo del grupo.</figcaption></figure><div class="community-copy"><h2 id="community-title">Aprender de campo en campo.</h2><p>El grupo nació en el marco de Cambio Rural. Las reuniones en los establecimientos permiten conocer distintas producciones, conversar sobre las dificultades y compartir soluciones.</p><p>Los relatos, las fotografías y las publicaciones reúnen parte de ese recorrido por el centro y sur de Córdoba.</p>${internal('#quienes-somos/historia','Recorrer nuestra historia')}</div></div></section>
 <section class="section wrap" aria-labelledby="journal-title"><div class="section-heading"><h2 id="journal-title">Voces y memoria del grupo.</h2>${internal('#quienes-somos/contenido-mediatico','Explorar el archivo')}</div><div class="journal-grid">
 <article class="journal-card"><img class="media-cover" src="${asset('assets/luciana-sagripanti.jpeg')}" width="750" height="375" alt="Luciana Sagripanti en el campo" loading="lazy"><small>Entrevistas y experiencias</small><h3>Quedarse y seguir produciendo.</h3><p>Luciana y otras personas del grupo comparten sus recorridos en la prensa y el archivo audiovisual.</p>${internal('#quienes-somos/contenido-mediatico','Leer y escuchar sus historias')}</article>
 <article class="journal-card"><a class="media-cover real-book-cover" href="#quienes-somos/bibliografia" aria-label="Conocer el libro Agroecología a la Carta"><img src="${asset('assets/portada-agroecologia-horizontal.png')}" width="775" height="734" alt="Portada de Agroecología a la Carta, compilado por Claudio Sarmiento" loading="lazy"></a><small>Agroecología a la Carta, 2022</small><h3>Nuestra historia, escrita.</h3><p>Darío Colaneri cuenta el recorrido de Nueva Semilla en este libro compilado por Claudio Sarmiento.</p>${internal('#quienes-somos/bibliografia','Conocer las publicaciones')}</article>
 <article class="journal-card"><a class="media-cover archive-film-cover" href="#quienes-somos/20-anos" aria-label="Ver el recorrido audiovisual de los veinte años"><img src="${asset('assets/archivo-130.png')}" width="960" height="540" alt="Fotograma del archivo audiovisual de Nueva Semilla" loading="lazy"></a><small>Archivo audiovisual, 2006–2026</small><h3>Veinte años de encuentros.</h3><p>Personas, campos y momentos que fueron haciendo a Nueva Semilla.</p>${internal('#quienes-somos/20-anos','Ver el video del grupo')}</article>
 </div></section>`;
}
function advice(id){
 const item=D.advice.find(x=>x.id===id)||D.advice[0];
 return intro('asesoramiento')+`<div class="wrap page-body advice-layout">${subnav(D.advice,'asesoramiento',item.id,'side-nav','Especialidades de asesoramiento')}<div><section class="detail-intro">${eyebrow(item.name)}<h2>${escape(item.title)}</h2><p>${escape(item.description)}</p><div class="tags">${item.topics.map(t=>`<span>${escape(t)}</span>`).join('')}</div></section>${item.people.length?`<div class="people-heading"><h3>Personas que comparten este saber</h3></div>${people(item.people,undefined,4)}`:'<p class="notice">Próximamente incorporaremos las personas referentes de esta especialidad.</p>'}<div class="detail-actions actions">${item.link?ext(D.links[item.link],item.linkLabel,'button'):''}${internal('#quienes-somos/contacto','Contacto')}</div></div></div>`;
}
function proposals(id){
 const item=D.proposals.find(x=>x.id===id)||D.proposals[0];
 const image=item.id==='workshops'?'archivo-190.png':item.id==='voluntariados'?'archivo-130.png':'archivo-45.png';
 const projects=item.projects?.length?`<section class="volunteer-projects"><h3>Estos son los proyectos del grupo que aceptan voluntarios:</h3><div class="volunteer-project-grid">${item.projects.map(project=>`<article class="volunteer-project"><h4>${escape(project.name)}</h4>${project.workaway?ext(project.workaway,'Perfil de Workaway','button secondary'):''}<p>Contacto directo por WhatsApp: <span>próximamente.</span></p></article>`).join('')}</div></section>`:'';
 const action=item.link?ext(D.links[item.link],item.action,'button'):item.href?internal(item.href,item.action,'button'):'';
 const note=item.note?`<p class="small">${escape(item.note)}</p>`:'';
 return intro('propuestas')+`<div class="wrap page-body">${subnav(D.proposals,'propuestas',item.id,'subnav','Tipos de propuestas')}<article class="proposal"><div class="proposal-copy">${eyebrow(item.name)}<h2>${escape(item.title)}</h2><p>${escape(item.description)}</p>${action}${note}${projects}</div><figure class="proposal-art"><img src="${asset('assets/'+image)}" alt="Encuentros y prácticas compartidas, archivo audiovisual de Nueva Semilla" width="960" height="540"></figure></article><p class="photo-credit">Fotografías del archivo de los 20 años de Nueva Semilla.</p></div>`;
}
function gastronomy(id,detail){
 const active=D.gastronomy.find(x=>x.id===id)?.id||'tiendas';
 let body='';
 if(active==='tiendas') body=`<article class="split-feature"><div>${eyebrow('Villa María')}<h2 class="section-title">Almacén De Mi Tierra</h2><p>Un punto de encuentro con alimentos agroecológicos y sus productores en Villa María. Conocé el almacén y su propuesta.</p></div><aside class="feature-aside"><strong>Alimentos con origen.</strong><p>Visitá el sitio del almacén para consultar su oferta y formas de contacto.</p>${ext(D.links.tienda,'Visitar De Mi Tierra')}</aside></article>`;
 if(active==='ferias') body=`<article class="split-feature"><div>${eyebrow('Alpa Corral')}<h2 class="section-title">Encontrarnos en la feria.</h2><p>La Feria de Artesanos y Productores Locales de Alpa Corral es uno de los espacios donde Darío Colaneri acerca sus productos y comparte el trabajo del campo.</p><p>Conocé la feria a través de la información municipal. Consultá la programación vigente antes de viajar.</p></div><aside class="feature-aside"><strong>De las manos<br>de quienes producen.</strong><p>Alimentos, oficios y encuentros del territorio.</p>${ext(D.links.feria,'Conocer la feria de Alpa Corral')}</aside></article>`;
 if(active==='venta-directa'){
  const item=D.products.find(x=>x.id===detail);
  body=`${eyebrow('Conocer el origen')}<h2 class="section-title">Del productor a tu mesa.</h2>${subnav(D.products,'gastronomia/venta-directa',detail,'nested-nav','Productos de venta directa')}`;
  body+=item?`<article class="detail-intro product-detail">${eyebrow(item.producer)}<h2>${escape(item.name)}</h2><p class="description">${escape(item.description)}</p>${item.people?.length?`<div class="people-heading"><h3>Personas que comparten esta producción</h3></div>${people(item.people,undefined,4)}`:''}${productProfiles(item)}<p class="notice">Consultá con cada productor la disponibilidad, las presentaciones y las modalidades de entrega. Los canales directos se incorporarán cuando estén confirmados.</p><div class="actions">${(item.participants||(item.participant?[item.participant]:[])).map(participantExternal).join('')}${internal('#quienes-somos/contacto','Canales de contacto')}</div></article>`:`<div class="product-grid">${D.products.map(p=>`<a href="#gastronomia/venta-directa/${escape(p.id)}" class="product-card"><h3>${escape(p.name)}</h3><p>${escape(p.producer)}</p><span class="text-link">Conocer el producto</span></a>`).join('')}</div>`;
 }
 if(active==='experiencias'){
  const item=D.experiences.find(x=>x.id===detail);
  body=`${eyebrow('Experiencias y agroturismo')}<h2 class="section-title">Compartir el tiempo del campo.</h2>${subnav(D.experiences.map(x=>({...x,name:x.title+' · '+x.name})),'gastronomia/experiencias',detail,'nested-nav','Experiencias rurales')}`;
  body+=item?`<article class="detail-intro product-detail">${eyebrow('Establecimiento: '+item.name)}<h2>${escape(item.title)}</h2>${placeDetails(item,true)}<p class="description">${escape(item.description)}</p><p class="notice">Fechas, duración, valores y reservas se incorporarán cuando el emprendimiento confirme su propuesta.</p><div class="actions">${internal('#quienes-somos/participantes/'+item.participant,'Conocer el emprendimiento')}${participantExternal(item.participant)}${internal('#quienes-somos/contacto','Contacto')}</div></article>`:`<div class="experience-grid">${D.experiences.map(x=>`<article class="experience-card">${eyebrow(x.name)}<h2>${escape(x.title)}</h2><p>${escape(x.description)}</p>${internal('#gastronomia/experiencias/'+x.id,'Conocer la experiencia')}</article>`).join('')}</div>`;
 }
 if(active==='slow-food')body=`<article class="split-feature"><div>${eyebrow('Slow Food Farms')}<h2 class="section-title">El alimento, el territorio<br>y sus tiempos.</h2><p>Un espacio para acercarnos a iniciativas que ponen en el centro el origen de los alimentos, la biodiversidad y el vínculo con quienes producen.</p></div><aside class="feature-aside"><strong>Un espacio en construcción.</strong><p>Las granjas, su participación en Slow Food y sus propuestas se incorporarán una vez confirmadas.</p></aside></article>`;
 return intro('gastronomia')+`<div class="wrap page-body">${subnav(D.gastronomy,'gastronomia',active,'subnav','Productos y experiencias')}${body}</div>`;
}
function map(){
 return intro('mapa')+`<div class="wrap page-body"><section class="map-feature"><div class="map-copy">${eyebrow('ALdeA · Agricultura libre de agroquímicos')}<h2>Otra agricultura<br>ya está<br><em>echando raíces.</em></h2><p>Explorá las experiencias reunidas en el mapa de la Agricultura Libre de Agroquímicos del centro-sur de Córdoba.</p><p>Un proyecto coordinado por Claudio Sarmiento, junto a Daniel Bellomo, que hace visibles distintas formas de producir y habitar el territorio.</p>${ext(D.links.mapa,'Abrir el mapa interactivo','button')}</div><div class="map-art"><svg viewBox="0 0 500 390" role="img" aria-label="Ilustración de territorios conectados; no representa ubicaciones geográficas"><g fill="none" stroke="#bec8ac" stroke-width="1.5"><path d="M-20 90Q130-50 290 100T540 40M-20 120Q140-20 300 130T540 70M-20 150Q150 10 310 160T540 100M-20 180Q160 40 320 190T540 130M-20 210Q170 70 330 220T540 160M-20 240Q180 100 340 250T540 190M-20 270Q190 130 350 280T540 220M-20 300Q200 160 360 310T540 250M-20 330Q210 190 370 340T540 280M-20 360Q220 220 380 370T540 310"/></g><path d="M160 76L244 160L359 105M244 160L174 278L338 299L359 105" fill="none" stroke="#798a63" stroke-width="2" stroke-dasharray="5 7"/><g fill="#253d30" stroke="#e2e7d6" stroke-width="8"><circle cx="160" cy="76" r="13"/><circle cx="244" cy="160" r="18"/><circle cx="359" cy="105" r="12"/><circle cx="174" cy="278" r="13"/><circle cx="338" cy="299" r="12"/></g><circle cx="244" cy="160" r="7" fill="#e5b260"/><text x="240" y="228" fill="#253d30" font-family="Georgia,serif" font-size="35">Córdoba</text></svg><small>Territorios conectados · Ilustración conceptual</small></div></section></div>`;
}
function mediaItems(filter='Todos'){
 return D.media.filter(x=>filter==='Todos'||x[1]===filter).sort((a,b)=>(parseInt(b[0])||0)-(parseInt(a[0])||0)).map(([year,type,title,desc,url])=>`<a class="media-item" href="${escape(url)}" target="_blank" rel="noopener noreferrer"><span class="media-symbol" aria-hidden="true">${type==='Video'?'▷':'≡'}</span><div><small>${/^\d{4}$/.test(year)?`<time datetime="${escape(year)}">${escape(year)}</time>`:escape(year)} · ${type==='Video'?'Audiovisual':'Entrevista o artículo'}</small><h3>${escape(title)}</h3><p>${escape(desc)}</p>${newTabNotice}</div><span aria-hidden="true">↗</span></a>`).join('');
}
function archiveMedia(){
 const long='assets/“Si nos íbamos al pueblo, nos moríamos de pena”_ La decisión de Luciana de quedarse en las 100 hectáreas de La Milagrosa y pasar del tambo a hacer cría con base agroecológica – Bichos de Campo.mht';
 return `<details class="archive-details"><summary>Archivos de prensa conservados por el grupo</summary><p class="small muted">Copias de archivo en formato MHT para descargar y conservar.</p>${download('assets/redes-de-agroecologia-la-tinta.mht','Redes de agroecología · La Tinta')}${download('assets/webinar-agroecologia-unsam.mht','Webinar de agroecología · Noticias UNSAM')}${download(long,'La experiencia de Luciana · Bichos de Campo')}${ext('https://www.youtube.com/watch?v=0DU_IKDcAzE','Tierra sobre la mesa · Registro alternativo')}${ext('https://play.cine.ar/INCAA/produccion/8834','Tierra sobre la mesa · Cine.ar')}${ext('http://noqueremosinundarnos.blogspot.com/2017/12/cordoba-agroecologica-granja-malky-amboy.html','Córdoba Agroecológica · Granja Malky')}</details>`;
}
function bibliography(){
 const book=D.books[0];
 const sources=[
  ['https://www.unirioeditora.com.ar/wp-content/uploads/2022/11/978-987-688-504-1.pdf','Agroecología a la Carta · Edición de UniRío'],
  ['http://www.unirioeditora.com.ar/wp-content/uploads/2020/12/978-987-688-419-8.pdf','Córdoba agroecológica · Sarmiento y Rossi'],
  ['https://rdu.unc.edu.ar/items/3064ac2c-114e-41c7-96a9-83cec45a7b68','Trabajo académico sobre La Mandinga · UNC'],
  ['https://www.ungs.edu.ar/wp-content/uploads/2021/10/Programa-Detallado-II-CAAE-2021.pdf','II Congreso Argentino de Agroecología · Programa 2021'],
  ['https://www.unrc.edu.ar/unrc/n_comp.cdc?nota=35761','Proyecto de alimentos y bioinsumos con Nueva Semilla · UNRC'],
  ['https://www.unrc.edu.ar/unrc/HojaAparte/pdf/HA_XXXIII_1066.pdf','Taller de rescate de enjambres · UNRC'],
  ['https://www.ayv.unrc.edu.ar/2026/06/02/nueva-publicacion-el-mapa-de-la-agricultura-libre-de-agroquimicos-del-centro-sur-de-cordoba-2025/','Publicación del Mapa ALdeA 2025 · FAV-UNRC, 2026']
 ];
 return `<article class="book-feature"><img class="book-cover-image" src="${asset('assets/portada-agroecologia-horizontal.png')}" alt="Portada de Agroecología a la Carta, compilado por Claudio Sarmiento" width="775" height="734" loading="lazy"><div class="book-info">${eyebrow('Lectura destacada')}<h2>${escape(book.name)}</h2><p class="small">${escape(book.meta)}</p><p>${escape(book.description)}</p><div class="actions">${ext(encodeURI(book.file),'Leer el libro','button')}${download(book.file,'Descargar PDF')}</div></div></article>
 <div class="documents">${D.books.slice(1).map(item=>`<article class="document"><small>${escape(item.meta)}</small><h3>${escape(item.name)}</h3><p>${escape(item.description)}</p><div class="actions">${ext(encodeURI(item.file),'Leer PDF')}${download(item.file,'Descargar')}</div></article>`).join('')}</div>
 <details class="archive-details"><summary>Más fuentes y documentos del recorrido</summary>${sources.map(([url,label])=>ext(url,label)).join('')}${download('assets/Nueva_Semilla_Dossier_actualizado.docx','Dossier de fuentes del grupo · Septiembre 2026')}</details>`;
}
function about(id,detail){
 const active=D.about.find(x=>x.id===id)?.id||'agroecologia';
 let body='';
 if(active==='agroecologia')body=`<section class="reading-layout"><div><h2>Una forma de producir.<br>Una forma de relacionarnos.</h2><p>En Nueva Semilla entendemos la agroecología desde la experiencia compartida: cuidar el suelo, reconocer la diversidad, producir alimentos y sostener la vida de quienes habitan el campo.</p><p>Ese camino se construye con conocimientos técnicos y saberes de las familias productoras, con preguntas, ensayos y aprendizajes que circulan de un territorio a otro.</p><div class="principles"><article class="principle"><h3>Cuidar la tierra</h3><p>Mirar el suelo, el agua, las plantas, los animales y sus relaciones como parte de un sistema vivo.</p></article><article class="principle"><h3>Compartir saberes</h3><p>Aprender de la experiencia, escuchar a otras personas y acompañar los procesos de cada campo.</p></article><article class="principle"><h3>Acercar los alimentos</h3><p>Reconocer a quienes producen y crear vínculos entre la producción, la mesa y el territorio.</p></article></div><div class="detail-actions">${internal('#quienes-somos/bibliografia','Profundizar en nuestras lecturas')}</div></div><figure class="reading-photo"><img src="${asset('assets/archivo-85.png')}" width="960" height="540" alt="Infancias descubriendo la vida en un cultivo, archivo del grupo"><figcaption>Aprender junto a la tierra · Archivo de Nueva Semilla.</figcaption></figure></section>`;
 if(active==='historia')body=`<h2 class="sr-only">Historia del grupo</h2><div class="timeline">${D.timeline.map(([year,title,desc,source])=>`<article class="timeline-item"><div class="timeline-year">${escape(year)}</div><div><h3>${escape(title)}</h3><p>${escape(desc)}</p>${source.startsWith('#')?internal(source,'Ver el recorrido'):ext(source,'Consultar la fuente')}</div></article>`).join('')}</div>`;
 if(active==='participantes'){
  const p=D.participants.find(x=>x.id===detail);
  body=p?`<div class="participant-layout">${subnav(D.participants,'quienes-somos/participantes',p.id,'side-nav','Emprendimientos y participantes')}<article class="participant-panel">${eyebrow(p.kind==='person'?'Participante':p.kind==='people'?'Participantes':'Establecimiento')}<h2>${escape(p.name)}</h2>${placeDetails(p,!['person','people'].includes(p.kind))}<p>${escape(p.description)}</p>${p.people?people(p.people,p.id):''}<div class="actions">${participantLinks(p)}</div><div class="detail-actions">${internal('#quienes-somos/participantes','Ver todas las fichas')}</div></article></div>`:participantsIndex();
 }
 if(active==='contenido-mediatico')body=`<h2 class="sr-only">Archivo y noticias</h2><div class="media-filters" role="group" aria-label="Filtrar el archivo">${[['Todos','Todo'],['Video','Audiovisuales'],['Lectura','Lecturas']].map(([filter,label])=>`<button type="button" class="filter-button" data-filter="${filter}" aria-pressed="${filter===mediaFilter}">${label}</button>`).join('')}<span class="result-count" role="status" aria-live="polite" aria-atomic="true">${D.media.filter(item=>mediaFilter==='Todos'||item[1]===mediaFilter).length} registros</span></div><div class="media-list">${mediaItems(mediaFilter)}</div>${archiveMedia()}`;
 if(active==='20-anos')body=`<section><div class="anniversary-intro"><strong class="anniversary-number" aria-hidden="true">20</strong><div><h2 id="anniversary-title">Veinte años de encuentros.</h2><p id="anniversary-description">Registro audiovisual de Nueva Semilla. Reúne imágenes de personas, campos y encuentros compartidos a lo largo de veinte años.</p></div></div><video class="anniversary-video" aria-labelledby="anniversary-title" aria-describedby="anniversary-description video-caption" controls playsinline preload="metadata" poster="${asset('assets/archivo-15.png')}"><source src="assets/20-anos-de-nueva-semilla.mp4" type="video/mp4">Tu navegador no reproduce este video. Podés descargarlo con el enlace de abajo.</video><p id="video-caption" class="video-caption">20 años de Nueva Semilla. Archivo del grupo.</p>${download('assets/20-anos-de-nueva-semilla.mp4','Descargar el video')}</section>`;
 if(active==='bibliografia')body=bibliography();
 if(active==='contacto')body=`<section class="contact-layout"><div>${eyebrow('Sigamos en contacto')}<h2>Todo empieza<br>con un encuentro.</h2><p>¿Querés conocer más sobre Nueva Semilla, acercarte a una experiencia o explorar los saberes que comparte la red?</p><p>Podés visitar la página de Facebook del grupo. Los canales directos de consulta se incorporarán próximamente.</p><div class="detail-actions">${ext(D.links.facebook,'Visitar Nueva Semilla en Facebook','button')}</div></div><div><article class="contact-card"><h3>Consultas y actividades</h3><p>Estamos preparando los canales de consulta por WhatsApp y por la web para acercarte a las personas y propuestas de la red.</p></article><article class="contact-card"><h3>Productos y experiencias</h3><p>La disponibilidad, las reservas y las formas de pago se confirmarán con cada emprendimiento. Las consultas y los pagos todavía no están habilitados en este sitio.</p></article></div></section>`;
 return intro('quienes-somos')+`<div class="wrap page-body">${subnav(D.about,'quienes-somos',active,'subnav','Secciones de Quiénes Somos')}${body}</div>`;
}
const aliases={
 'contenido-mediatico':'quienes-somos/contenido-mediatico',
 'archivo-y-noticias':'quienes-somos/contenido-mediatico',
 'quienes-somos/archivo-y-noticias':'quienes-somos/contenido-mediatico',
 'bibliografia':'quienes-somos/bibliografia',
 'veinte-anos':'quienes-somos/20-anos',
 'productos-y-experiencias':'gastronomia',
 'propuestas/talleres':'propuestas/workshops'
};
function parseHash(value=location.hash) {
 const raw=value.replace(/^#/,'');
 const queryIndex=raw.indexOf('?');
 const path=(queryIndex<0?raw:raw.slice(0,queryIndex)).replace(/\/+$/,'')||'inicio';
 const params=new URLSearchParams(queryIndex<0?'':raw.slice(queryIndex+1));
 return {path,params};
}
const filterFromParams=params=>params.get('tipo')==='video'?'Video':params.get('tipo')==='lectura'?'Lectura':'Todos';
function resolveRoute(hash) {
 const parts=hash.split('/');
 const [section,id,detail]=parts;
 const result={section,id,detail,title:'',crumbs:[],valid:false};
 if((section==='inicio'||section==='explorar')&&parts.length===1)return {...result,valid:true};
 if(section==='mapa'&&parts.length===1)return {...result,title:names.mapa,valid:true};
 if(section==='asesoramiento'||section==='propuestas'){
  const items=section==='asesoramiento'?D.advice:D.proposals;
  const item=id?items.find(entry=>entry.id===id):items[0];
  if(!item||parts.length>2)return result;
  return {...result,id:item.id,title:item.name,crumbs:[[item.name,'#'+section+'/'+item.id]],valid:true};
 }
 if(section==='gastronomia'){
  const category=id?D.gastronomy.find(entry=>entry.id===id):D.gastronomy[0];
  if(!category||parts.length>3)return result;
  const crumbs=[[category.name,'#gastronomia/'+category.id]];
  let title=category.name;
  if(detail){
   const items=category.id==='venta-directa'?D.products:category.id==='experiencias'?D.experiences:[];
   const item=items.find(entry=>entry.id===detail);
   if(!item)return result;
   title=item.name===undefined?item.title:(category.id==='experiencias'?item.title:item.name);
   crumbs.push([title,'#gastronomia/'+category.id+'/'+item.id]);
  }
  return {...result,id:category.id,title,crumbs,valid:true};
 }
 if(section==='quienes-somos'){
  const category=id?D.about.find(entry=>entry.id===id):D.about[0];
  if(!category||parts.length>3)return result;
  const crumbs=[[category.name,'#quienes-somos/'+category.id]];
  let title=category.name;
  if(detail){
   const item=category.id==='participantes'?D.participants.find(entry=>entry.id===detail):null;
   if(!item)return result;
   title=item.name;
   crumbs.push([item.name,'#quienes-somos/participantes/'+item.id]);
  }
  return {...result,id:category.id,title,crumbs,valid:true};
 }
 return result;
}
function notFound(section) {
 const sectionKnown=Object.hasOwn(names,section);
 return `<section class="wrap page-body route-not-found"><nav class="breadcrumb" aria-label="Ubicación"><ol><li><a href="#inicio">Inicio</a></li><li><span aria-current="page">Página no encontrada</span></li></ol></nav>${eyebrow('Seguimos cerca')}<h1>No encontramos esta página.</h1><p>Es posible que el enlace esté incompleto. Podés volver a explorar la red desde aquí.</p><div class="actions">${internal(sectionKnown?'#'+section:'#quienes-somos/participantes',sectionKnown?'Volver a '+names[section]:'Conocer los emprendimientos','button')}${internal('#inicio','Ir al inicio')}</div></section>`;
}
// Keep scroll and archive filters with each history entry, including Back/Forward.
const historyKey='nuevaSemillaView';
const viewMemory=new Map();
let activeEntry=null;
let activeHash=null;
let entryCounter=0;
let firstRender=true;
let navigationFrame=0;
let pendingNativeHash=null;
let pendingFilterNavigation=null;
const newEntryKey=()=>Date.now().toString(36)+'-'+(++entryCounter);
if('scrollRestoration' in history)history.scrollRestoration='manual';
function viewSnapshot(){return {scrollY:window.scrollY||0,filter:mediaFilter};}
function rememberView(persist=true){
 if(!activeEntry)return;
 const snapshot=viewSnapshot();
 viewMemory.set(activeEntry,snapshot);
 const stored=history.state?.[historyKey];
 if(persist&&stored?.key===activeEntry){
  history.replaceState({...history.state,[historyKey]:{...stored,...snapshot}},'');
 }
}
function currentEntry(){
 let entry=history.state?.[historyKey];
 if(!entry||typeof entry.key!=='string'||entry.hash!==location.hash){
  entry={key:newEntryKey(),hash:location.hash,scrollY:0,filter:'Todos'};
  history.replaceState({...history.state,[historyKey]:entry},'');
 }
 return entry;
}
function closeMenu(){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');}
function route(restore=false,filterNavigation=null){
 const entry=currentEntry();
 const snapshot=filterNavigation||viewMemory.get(entry.key)||entry;
 const parsed=parseHash();
 let hash=parsed.path;
 if(Object.hasOwn(aliases,hash)){
  hash=aliases[hash];
  const query=parsed.params.toString();
  const canonicalHash='#'+hash+(query?'?'+query:'');
  try {
   history.replaceState({...history.state,[historyKey]:{...entry,hash:canonicalHash}},'',canonicalHash);
   entry.hash=canonicalHash;
  } catch {
   // An older shared hash remains a valid address even if URL rewriting is restricted.
  }
 }
 activeEntry=entry.key;
 activeHash=location.hash;
 mediaFilter=filterFromParams(parsed.params);
 const current=resolveRoute(hash);
 routeCrumbs=current.crumbs;
 if(!current.valid)main.innerHTML=notFound(current.section);
 else switch(current.section){
  case 'asesoramiento':main.innerHTML=advice(current.id);break;
  case 'propuestas':main.innerHTML=proposals(current.id);break;
  case 'gastronomia':main.innerHTML=gastronomy(current.id,current.detail);break;
  case 'mapa':main.innerHTML=map();break;
  case 'quienes-somos':main.innerHTML=about(current.id,current.detail);break;
  default:main.innerHTML=home();
 }
 document.title=(current.valid?(current.title?current.title+' · ':''):'Página no encontrada · ')+'Nueva Semilla · Territorios agroecológicos';
 nav.querySelectorAll('a').forEach(link=>{
  if(current.valid&&link.dataset.section===current.section)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 });
 closeMenu();
 const announceRoute=!firstRender&&!filterNavigation;
 if(announceRoute)main.focus({preventScroll:true});
 firstRender=false;
 const thisFrame=++navigationFrame;
 requestAnimationFrame(()=>{
  if(thisFrame!==navigationFrame)return;
  if(restore||filterNavigation)window.scrollTo({top:Number(snapshot.scrollY)||0,behavior:'instant'});
  else if(hash==='explorar')document.querySelector('#explorar')?.scrollIntoView({behavior:'instant'});
  else window.scrollTo({top:0,behavior:'instant'});
  if(filterNavigation)main.querySelector(`[data-filter="${mediaFilter}"]`)?.focus({preventScroll:true});
  if(announceRoute){
   const announcement=document.querySelector('#route-announcement');
   if(announcement)announcement.textContent=current.valid?'Página actual: '+(current.title||names[current.section]||'Inicio'):'Página no encontrada';
  }
  rememberView();
 });
}
function updateMediaFilter(filter){
 rememberView();
 mediaFilter=filter;
 const params=parseHash().params;
 if(filter==='Todos')params.delete('tipo');
 else params.set('tipo',filter==='Video'?'video':'lectura');
 const query=params.toString();
 const href='#quienes-somos/contenido-mediatico'+(query?'?'+query:'');
 const snapshot=viewSnapshot();
 const entry={...(history.state?.[historyKey]||{}),key:activeEntry,hash:href,...snapshot};
 if(href!==location.hash){
  try{
   history.replaceState({...history.state,[historyKey]:entry},'',href);
   activeHash=location.hash;
  }catch{
   pendingFilterNavigation={hash:href,...snapshot};
   pendingNativeHash=href;
   location.hash=href;
  }
 }
 main.querySelectorAll('[data-filter]').forEach(control=>control.setAttribute('aria-pressed',String(control.dataset.filter===filter)));
 main.querySelector('.media-list').innerHTML=mediaItems(filter);
 main.querySelector('.result-count').textContent=D.media.filter(item=>filter==='Todos'||item[1]===filter).length+' registros';
 rememberView();
}
function navigate(href){
 rememberView();
 if(href!==location.hash){
  try {
   history.pushState({[historyKey]:{key:newEntryKey(),hash:href,scrollY:0,filter:'Todos'}},'',href);
  } catch {
   // Native fragment navigation works when a local-file origin restricts pushState.
   pendingNativeHash=href;
   location.hash=href;
   return;
  }
 }
 route(false);
}
menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&nav.classList.contains('open')){closeMenu();menu.focus();}});
document.addEventListener('click',event=>{
 const link=event.target.closest('a');
 if(!link||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 if(link.classList.contains('skip-link')){event.preventDefault();main.focus();main.scrollIntoView({behavior:'instant'});return;}
 const href=link.getAttribute('href');
 if(!href?.startsWith('#')||link.hasAttribute('download')||link.target==='_blank')return;
 event.preventDefault();
 navigate(href);
});
main.addEventListener('click',event=>{
 const button=event.target.closest('[data-filter]');
 if(!button||!['Todos','Video','Lectura'].includes(button.dataset.filter))return;
 updateMediaFilter(button.dataset.filter);
});
let scrollFramePending=false;
window.addEventListener('scroll',()=>{
 if(scrollFramePending)return;
 scrollFramePending=true;
 requestAnimationFrame(()=>{scrollFramePending=false;rememberView();});
},{passive:true});
function historyNavigation(){
 if(activeHash===location.hash)return;
 rememberView(false);
 const restoring=pendingNativeHash!==location.hash&&Boolean(history.state?.[historyKey]);
 const filterNavigation=pendingFilterNavigation?.hash===location.hash?pendingFilterNavigation:null;
 pendingNativeHash=null;
 pendingFilterNavigation=null;
 route(restoring,filterNavigation);
}
window.addEventListener('popstate',historyNavigation);
window.addEventListener('hashchange',historyNavigation);
window.addEventListener('pagehide',()=>rememberView());
// The logo is decorative motion: it can be stopped without hiding the brand.
function setupLogoMotion(){
 const logo=document.querySelector('#brand-logo');
 const button=document.querySelector('#logo-motion-toggle');
 if(!logo||!button)return;
 const animatedSrc=logo.dataset.animatedSrc;
 const staticSrc=logo.dataset.staticSrc;
 if(!animatedSrc||!staticSrc)return;
 const reducedSource=logo.closest('picture')?.querySelector('source[media*="prefers-reduced-motion"]');
 const preference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 let paused=Boolean(preference?.matches);
 function setPaused(value){
  paused=value;
  const source=paused?staticSrc:animatedSrc;
  logo.setAttribute('src',source);
  if(reducedSource)reducedSource.setAttribute('srcset',source);
  button.setAttribute('aria-pressed',String(paused));
  button.setAttribute('aria-label',(paused?'Reanudar':'Pausar')+' la animación del logo de Nueva Semilla');
  button.textContent=paused?'Reanudar animación':'Pausar animación';
 }
 setPaused(paused);
 button.hidden=false;
 button.addEventListener('click',()=>setPaused(!paused));
 const preferenceChanged=event=>setPaused(event.matches);
 if(preference?.addEventListener)preference.addEventListener('change',preferenceChanged);
 else preference?.addListener?.(preferenceChanged);
}
setupLogoMotion();
route(Boolean(history.state?.[historyKey]));
})();
