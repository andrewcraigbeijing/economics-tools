/* Photos stay in memory until the student explicitly submits to an enabled backend. */
const diagramCheckState={image:null,task:'',diagramId:'other',pending:null,revision:0,photoRevision:0};
function diagramCheckEndpoint() {
 const config = window.RWE_CONFIG || {};
 try {
  const endpoint = new URL(config.supabase?.diagramEnabled
   ? new URL('/functions/v1/diagram-check', config.supabase.url)
   : config.diagramApiUrl);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) return '';
  const path = config.supabase?.diagramEnabled ? '/functions/v1/diagram-check' : '/api/diagram-check';
  return endpoint.pathname === path ? endpoint.href : '';
 } catch {
  return '';
 }
}
async function diagramCheckReady(endpoint) {
 try {
  const response = await fetch(endpoint + '/health', {
   signal: AbortSignal.timeout(8000), credentials: 'omit', referrerPolicy: 'no-referrer'
  });
  return response.ok && (await response.json()).ready === true;
 } catch {
  return false;
 }
}
function stopDiagramReview(){diagramCheckState.pending?.abort();diagramCheckState.pending=null}
function diagramChecker(){
 const endpoint = diagramCheckEndpoint();
 const supabase = window.RWE_CONFIG?.supabase;
 const usesClassCode = Boolean(endpoint && supabase?.diagramEnabled);
 const teacherReview = usesClassCode && typeof teacherAuthenticated !== 'undefined' && teacherAuthenticated && Boolean(teacherKey);
 const studentReview = usesClassCode && !teacherReview && typeof studentSession !== 'undefined' && Boolean(studentSession?.code);
 const showClassCode = usesClassCode && !teacherReview && !studentReview;
 let ready = Boolean(endpoint && !usesClassCode);
 const state=diagramCheckState;const available=EconDiagramCards.decks.filter(c=>!c.level||courseLevel()==='HL');if(!available.some(c=>c.id===state.diagramId))state.diagramId='other';
 app.innerHTML=intro('A second look at your diagram.','Photograph or upload your drawing, describe what you intended, and ask AI to flag obvious errors. Feedback is a study aid, not an IB mark.')+`<div class="checker-layout"><section class="panel"><label for="checker-diagram">What are you trying to draw?</label><select id="checker-diagram"><option value="other">Other / describe the task below</option>${available.map(d=>`<option value="${d.id}">${esc(d.title)}${d.level?' · HL':''}</option>`).join('')}</select><label for="checker-task">Question or intended diagram</label><textarea id="checker-task" rows="3" maxlength="1500" placeholder="For example: Show a tax reducing consumption of sugary drinks, including the consumer price, producer price and tax wedge."></textarea><div class="photo-controls"><label class="file-button">Upload drawing<input id="checker-upload" type="file" accept="image/jpeg,image/png,image/webp"></label><label class="file-button">Take a photo<input id="checker-camera" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"></label></div><p class="saved">JPG, PNG or WebP up to 10 MB. Convert HEIC first. Include the full diagram and all labels in good light. Photograph only the diagram; leave names and faces out.</p><div id="checker-preview" class="checker-preview"></div><div class="controls"><button id="checker-rotate" class="secondary">Rotate photo</button><button id="checker-remove" class="secondary">Remove photo</button></div><p id="checker-image-status" class="saved" role="status"></p><p class="saved">${endpoint?'Only when you press Send, this image, task and '+courseLevel()+' level go to the backend and Alibaba Cloud Qwen-VL for review. Leave personal details out of the task and photo.':'AI photo feedback is not connected yet. You can prepare a photo and use the model checklist below; no image will be sent.'} The photo is held in this tab’s memory, not saved in browser storage.</p><p id="checker-connection" class="saved" role="status">${usesClassCode?'Checking AI availability…':endpoint?'AI photo feedback is available.':'AI photo feedback is not connected yet.'}</p>${showClassCode?'<label for="checker-class-code">Class submission code</label><input id="checker-class-code" type="password" autocomplete="off" maxlength="256" aria-describedby="checker-code-help"><p id="checker-code-help" class="saved">Use the same code you use to submit work to your teacher. Teachers can use the button below.</p>':teacherReview?'<p class="saved">Teacher trial: your signed-in teacher account will authorise this review.</p>':studentReview?'<p class="saved">Your class login will authorise this review.</p>':''}<button id="checker-submit">${showClassCode?'Submit with class code':'Send photo for AI feedback'}</button>${usesClassCode?'<button id="checker-submit-teacher" class="secondary">Submit as teacher</button>':''}<button id="checker-cancel" class="secondary" hidden>Cancel review</button><p id="checker-status" class="saved" role="status"></p></section><section><div class="panel"><span class="eyebrow">WHAT THE CHECKER LOOKS FOR</span><h3>Economic relationships, not artistic style.</h3><ul class="steps"><li>Readable axes and appropriate units.</li><li>Curve names and the direction of a shift.</li><li>Equilibrium points and relevant projections.</li><li>Welfare areas when the task requires them.</li></ul><p>Faint handwriting or cropped labels should lead to a request for a clearer photo, not a guessed error. You should still check the feedback against your course material.</p><div id="checker-model"></div></div><div id="checker-results" class="practice-space" aria-live="polite"></div></section></div>`;
 const classCode = document.querySelector('#checker-class-code');
 if (classCode && typeof prefillStudentForm === 'function') {
  prefillStudentForm(app, { code: '#checker-class-code' });
 }
 const root=document.querySelector('.checker-layout'),input=document.querySelector('#checker-task'),select=document.querySelector('#checker-diagram'),status=document.querySelector('#checker-status'),imageStatus=document.querySelector('#checker-image-status'),submit=document.querySelector('#checker-submit'),teacherSubmit=document.querySelector('#checker-submit-teacher'),cancel=document.querySelector('#checker-cancel');let loading=false;
 select.value=state.diagramId;input.value=state.task;
 function showImage(){document.querySelector('#checker-preview').innerHTML=state.image?`<img src="${state.image.url}" alt="Your diagram photo ready for review">`:'<p>No photo selected yet.</p>';document.querySelector('#checker-rotate').disabled=!state.image||loading;document.querySelector('#checker-remove').disabled=!state.image||loading;document.querySelector('#checker-upload').disabled=loading;document.querySelector('#checker-camera').disabled=loading;submit.disabled=!ready||!state.image||loading||Boolean(state.pending);if(teacherSubmit)teacherSubmit.disabled=submit.disabled}
 function model(){const d=available.find(d=>d.id===state.diagramId);document.querySelector('#checker-model').innerHTML=d?`<details><summary>Compare with the model and checklist</summary>${EconDiagramCards.svg(d)}<ul class="steps">${d.checks.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></details>`:'<p class="saved">Choose a model above to see a self-check checklist, or describe another economics diagram for AI review when connected.</p>'}
 function changed(){stopDiagramReview();state.revision++;document.querySelector('#checker-results').innerHTML='';status.textContent='';cancel.hidden=true;showImage()}
 select.onchange=()=>{const previous=available.find(d=>d.id===state.diagramId);state.diagramId=select.value;const next=available.find(d=>d.id===state.diagramId);if(!state.task||state.task===previous?.prompt){state.task=next?.prompt||'';input.value=state.task}changed();model()};input.oninput=()=>{state.task=input.value;changed()};
 async function decode(blob){const url=URL.createObjectURL(blob),img=new Image();try{await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('This image could not be opened. Try a JPG or PNG.'));img.src=url});return img}finally{URL.revokeObjectURL(url)}}
 function encode(image,rotate=false){const c=document.createElement('canvas'),scale=Math.min(1,2000/Math.max(image.naturalWidth,image.naturalHeight));const w=Math.max(1,Math.round(image.naturalWidth*scale)),h=Math.max(1,Math.round(image.naturalHeight*scale));c.width=rotate?h:w;c.height=rotate?w:h;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);if(rotate){ctx.translate(c.width,0);ctx.rotate(Math.PI/2)}ctx.drawImage(image,0,0,w,h);const url=c.toDataURL('image/jpeg',.9),data=url.split(',')[1];if(data.length>2800000)throw new Error('This image is still too large. Try a smaller photo or crop closer to the diagram.');return {url,data,mimeType:'image/jpeg',width:c.width,height:c.height}}
 async function upload(event){const file=event.target.files?.[0];event.target.value='';if(!file)return;changed();if(!['image/jpeg','image/png','image/webp'].includes(file.type)){imageStatus.textContent='Use a JPG, PNG or WebP photo. Convert HEIC first.';return}if(file.size>10*1024*1024){imageStatus.textContent='This photo is over 10 MB. Choose a smaller image.';return}const version=++state.photoRevision;loading=true;showImage();imageStatus.textContent='Preparing photo…';try{const image=await decode(file);if(image.naturalWidth*image.naturalHeight>32000000)throw new Error('The photo dimensions are too large. Resize it first.');const prepared=encode(image);if(!root.isConnected||version!==state.photoRevision)return;state.image=prepared;imageStatus.textContent=`Photo ready · ${prepared.width} × ${prepared.height}. Nothing has been sent.`}catch(e){if(root.isConnected)imageStatus.textContent=e.message}finally{if(root.isConnected){loading=false;showImage()}}}
 document.querySelector('#checker-upload').onchange=upload;document.querySelector('#checker-camera').onchange=upload;document.querySelector('#checker-remove').onclick=()=>{state.photoRevision++;changed();state.image=null;imageStatus.textContent='Photo removed from this tab.';showImage()};document.querySelector('#checker-rotate').onclick=async()=>{changed();const version=++state.photoRevision;loading=true;showImage();try{const image=await decode(await (await fetch(state.image.url)).blob());const rotated=encode(image,true);if(root.isConnected&&version===state.photoRevision){state.image=rotated;imageStatus.textContent='Photo rotated. Nothing has been sent.'}}catch(e){if(root.isConnected)imageStatus.textContent=e.message}finally{if(root.isConnected){loading=false;showImage()}}};
 cancel.onclick=()=>{changed();status.textContent='Review cancelled. Your photo is still available.'};
 if (teacherSubmit) teacherSubmit.onclick = () => {
  if (!ready || !state.image || state.pending) return;
  if (state.task.trim().length < 8) {
   status.textContent = 'Describe the question or intended diagram before sending.';
   input.focus();
   return;
  }
  if (teacherKey) {
   sendReview(true);
   return;
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'submission-dialog';
  dialog.innerHTML = '<form id="checker-teacher-form"><div class="section-title"><h2>Submit as teacher</h2><button type="button" id="checker-teacher-close" class="secondary">Close</button></div><p>Enter your teacher login key once for this tab. It is sent only to Econ Studio to authorise the review.</p><label for="checker-teacher-key">Teacher login key</label><input id="checker-teacher-key" type="password" autocomplete="off" required maxlength="256"><p id="checker-teacher-status" role="status"></p><button type="submit">Send for AI feedback</button></form>';
  document.body.append(dialog);
  dialog.showModal();
  dialog.querySelector('#checker-teacher-key').focus();
  dialog.querySelector('#checker-teacher-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove());
  dialog.querySelector('form').onsubmit = event => {
   event.preventDefault();
   const key = dialog.querySelector('#checker-teacher-key').value.trim();
   if (key.length < 8) {
    dialog.querySelector('#checker-teacher-status').textContent = 'Enter your teacher login key.';
    return;
   }
   teacherKey = key;
   dialog.close();
   sendReview(true);
  };
 };
 submit.onclick = () => sendReview(false);
 async function sendReview(asTeacher) {
  if (!ready || !state.image || state.pending) return;
  if (state.task.trim().length < 8) {
   status.textContent = 'Describe the question or intended diagram before sending.';
   input.focus();
   return;
  }
  const headers = { 'Content-Type': 'application/json' };
  if (usesClassCode) {
   if (asTeacher || teacherReview) {
    if (!teacherKey) {
     status.textContent = 'Select Submit as teacher to enter your teacher login key.';
     return;
    }
    headers.Authorization = 'Bearer ' + teacherKey;
   } else {
    const code = studentReview ? studentSession.code : classCode.value;
    if (code.length < 8) {
     status.textContent = 'Enter your class submission code before sending.';
     classCode.focus();
     return;
    }
    headers['X-Class-Code'] = code;
   }
   if (supabase.publishableKey) headers.apikey = supabase.publishableKey;
  }
  const controller = new AbortController();
  state.pending = controller;
  const version = state.revision;
  showImage();
  cancel.hidden = false;
  status.textContent = 'Reviewing the photo. This may take a minute…';
  const timer = setTimeout(() => controller.abort(), 100000);
  try {
   const { mimeType, data } = state.image;
   const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ context: state.task, diagramId: state.diagramId, level: courseLevel(), image: { mimeType, data } }),
    signal: controller.signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer'
   });
   const feedback = await response.json().catch(() => null);
   if ((asTeacher || teacherReview) && [401, 403].includes(response.status)) {
    teacherKey = '';
    teacherAuthenticated = false;
    throw new Error('Teacher key was not accepted. Select Submit as teacher to enter it again.');
   }
   if (!response.ok) throw new Error(feedback?.error || 'The review could not complete.');
   if (!root.isConnected || state.pending !== controller || version !== state.revision) return;
   if (asTeacher) teacherAuthenticated = true;
   renderDiagramFeedback(document.querySelector('#checker-results'), feedback);
   status.textContent = 'Feedback ready. Check each suggestion against the original question.';
  } catch (error) {
   if (root.isConnected && state.pending === controller) {
    status.textContent = error.name === 'AbortError'
     ? 'The review timed out. Try a clearer or smaller photo.'
     : error instanceof TypeError ? 'Could not connect to the diagram checker. Try again later.' : error.message;
   }
  } finally {
   clearTimeout(timer);
   if (state.pending === controller) {
    state.pending = null;
    if (root.isConnected) {
     cancel.hidden = true;
     showImage();
    }
   }
  }
 }
 showImage();model();
 if (usesClassCode) diagramCheckReady(endpoint).then(isReady => {
  if (!root.isConnected) return;
  ready = isReady;
  document.querySelector('#checker-connection').textContent = isReady
   ? 'AI photo feedback is available for a class-code trial.'
   : 'AI photo feedback is unavailable right now. The model checklist still works.';
  showImage();
 });
}
function renderDiagramFeedback(target,data){
 if(!data||!['clear','partly_readable','unreadable'].includes(data.readability)||!Array.isArray(data.issues)||!Array.isArray(data.strengths)||!Array.isArray(data.nextSteps)||!data.observed)throw new Error('The checker returned incomplete feedback.');
 const items=values=>values.map(value=>`<li>${esc(value)}</li>`).join('');
 const strengths=data.strengths.slice(0,2);
 const issues=data.readability==='unreadable'?[]:data.issues.slice(0,3);
 const suggestions=[...issues.map(issue=>issue.fix),...data.nextSteps]
  .filter((value,index,all)=>all.findIndex(other=>other.trim().toLowerCase()===value.trim().toLowerCase())===index)
  .slice(0,3);
 const issueLabels={clear_error:'Clear error',possible_error:'Possible issue',cannot_verify:'Cannot verify'};
 target.innerHTML=`<section class="panel checker-feedback">
  <h3>Diagram feedback</h3>
  <span class="tag">Photo readability: ${data.readability.replaceAll('_',' ')}</span>
  <h4>Attempted diagram</h4><p>${esc(data.summary)}</p>
  <h4>What works</h4>${strengths.length?`<ul class="steps">${items(strengths)}</ul>`:'<p>Nothing clear enough to confirm yet.</p>'}
  <h4>Errors to check</h4>${issues.length?issues.map(issue=>`<article class="checker-issue ${['clear_error','possible_error','cannot_verify'].includes(issue.severity)?issue.severity:'cannot_verify'}"><span class="tag">${issueLabels[issue.severity]||'Cannot verify'}</span><p><strong>${esc(issue.location)}:</strong> ${esc(issue.observation)} ${esc(issue.why)}</p></article>`).join(''):`<p>${data.readability==='unreadable'?'The photo is too unclear to check.':'No clear errors spotted. Check against the question.'}</p>`}
  <h4>Suggested improvements</h4>${suggestions.length?`<ul class="steps">${items(suggestions)}</ul>`:'<p>Compare each label with the task and model checklist.</p>'}
 </section>`;
}
nav.querySelector('a[href="#diagrams"]').insertAdjacentHTML('afterend','<a href="#diagram-checker">✓ <span>Diagram checker</span></a>');
const beforeDiagramCheckerRoute=route;route=function(){stopDiagramReview();if(location.hash==='#diagram-checker'){if(flashSketch){flashSketch.destroy();flashSketch=null}document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#diagram-checker'));diagramChecker();window.scrollTo(0,0);const active=nav.querySelector('.active');if(active&&matchMedia('(max-width:700px)').matches)nav.scrollLeft=Math.max(0,active.offsetLeft-nav.offsetLeft-12)}else beforeDiagramCheckerRoute()};route();
