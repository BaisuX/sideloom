"use strict";var v=Object.defineProperty;var w=Object.getOwnPropertyDescriptor;var E=Object.getOwnPropertyNames;var S=Object.prototype.hasOwnProperty;var b=(c,r)=>{for(var t in r)v(c,t,{get:r[t],enumerable:!0})},L=(c,r,t,e)=>{if(r&&typeof r=="object"||typeof r=="function")for(let s of E(r))!S.call(c,s)&&s!==t&&v(c,s,{get:()=>r[s],enumerable:!(e=w(r,s))||e.enumerable});return c};var F=c=>L(v({},"__esModule",{value:!0}),c);var x={};b(x,{default:()=>k});module.exports=F(x);var g=require("obsidian");var d=require("obsidian"),h="sideloom-dashboard-view",m="sideloom-tasks.md",I="sideloom-tasks",$=["\u661F\u671F\u65E5","\u661F\u671F\u4E00","\u661F\u671F\u4E8C","\u661F\u671F\u4E09","\u661F\u671F\u56DB","\u661F\u671F\u4E94","\u661F\u671F\u516D"],M=30,H=[{id:"t1",label:"\u5B8C\u6210 Sideloom \u63D2\u4EF6\u539F\u578B\u8BBE\u8BA1",priority:"high",due:"2026-05-31",done:!1},{id:"t2",label:"Review \u6280\u672F\u65B9\u6848\u6587\u6863",priority:"high",due:"2026-05-28",done:!0},{id:"t3",label:"\u540C\u6B65\u672C\u5468\u4EFB\u52A1\u5230\u624B\u673A\u7AEF",priority:"medium",due:"2026-06-01",done:!1},{id:"t4",label:"\u6574\u7406\u7075\u611F\u7B14\u8BB0\u5206\u7C7B\u6807\u7B7E",priority:"low",due:"2026-06-03",done:!1}],f=10,D=/^- \[(.)\] (.+?)( \| priority:(high|medium|low))?( \| due:(\d{4}-\d{2}-\d{2}))?\s*$/,p=class extends d.ItemView{constructor(t,e){super(t);this.clockInterval=null;this.tasks=[];this.currentFile=m;this.activeFilter="all";this.activeSort="default";this.plugin=e}getViewType(){return h}getDisplayText(){return"Sideloom"}getIcon(){return"layout-dashboard"}async onOpen(){await this.loadTasks();let t=this.contentEl;t.empty(),t.addClass("sideloom-dashboard"),t.innerHTML=this.buildHTML(),this.updateTime(),this.clockInterval=window.setInterval(()=>this.updateTime(),1e3),this.attachListeners()}async onClose(){this.clockInterval!==null&&(window.clearInterval(this.clockInterval),this.clockInterval=null),this.contentEl.empty()}async switchFile(t){this.currentFile=t,this.tasks=[],this.activeFilter="all",this.activeSort="default",await this.loadTasks(),this.renderFull()}async createTaskFile(t){let s=`sideloom-tasks-${t.replace(/[\\/:*?"<>|]/g,"-").trim()||"list"}.md`;this.app.vault.getAbstractFileByPath(s)||await this.app.vault.create(s,`# Sideloom \u5F85\u529E\u6E05\u5355
`),await this.switchFile(s)}fileName(t){return t.replace(/\.md$/,"").replace(/^sideloom-tasks-?/,"")||"\u4E3B\u6E05\u5355"}taskToMarkdown(t){let e=t.done?"x":" ",s=[`priority:${t.priority}`];return t.due&&s.push(`due:${t.due}`),`- [${e}] ${t.label} | ${s.join(" | ")}`}parseTaskLine(t,e){let s=t.match(D);return s?{id:`t${e}`,done:s[1]==="x",label:s[2].trim(),priority:s[4]||"medium",due:s[6]||""}:null}async loadTasks(){try{let e=(await this.app.vault.adapter.read(this.currentFile)).split(`
`),s=[];for(let n of e){let l=this.parseTaskLine(n,s.length+1);l&&s.push(l)}s.length>0?(this.tasks=s,f=s.length+10):this.tasks=[],await this.archiveOldTasks();return}catch{}this.currentFile===m?(this.tasks=structuredClone(H),await this.saveTasksToFile()):(this.tasks=[],await this.saveTasksToFile())}async saveTasksToFile(){let t=["# Sideloom \u5F85\u529E\u6E05\u5355",""];for(let e of this.tasks)t.push(this.taskToMarkdown(e));await this.app.vault.adapter.write(this.currentFile,t.join(`
`)+`
`)}async archiveOldTasks(){let t=new Date;t.setDate(t.getDate()-M);let e=t.toISOString().slice(0,10),s=[],n=[];for(let a of this.tasks)a.done&&(!a.due||a.due<e)?s.push(a):n.push(a);if(s.length===0)return;this.tasks=n;let l=this.currentFile.replace(/\.md$/,"-archive.md"),i=[];try{i=(await this.app.vault.adapter.read(l)).split(`
`),i[i.length-1]===""&&i.pop()}catch{i=["# Sideloom \u5F85\u529E\u6E05\u5355 (\u5F52\u6863)",""]}for(let a of s)i.push(this.taskToMarkdown(a));await this.app.vault.adapter.write(l,i.join(`
`)+`
`),await this.saveTasksToFile()}getFilteredTasks(){let t=new Date,e=t.toISOString().slice(0,10),s=new Date(t);s.setDate(s.getDate()+1);let n=s.toISOString().slice(0,10),l=new Date(t);l.setDate(l.getDate()+7);let i=l.toISOString().slice(0,10),a;switch(this.activeFilter){case"undone":a=this.tasks.filter(o=>!o.done);break;case"today":a=this.tasks.filter(o=>o.due===e);break;case"tomorrow":a=this.tasks.filter(o=>o.due===n);break;case"week":a=this.tasks.filter(o=>o.due>=e&&o.due<=i);break;default:a=[...this.tasks]}return this.sortTasks(a)}sortTasks(t){let e={high:0,medium:1,low:2};switch(this.activeSort){case"priority":return[...t].sort((s,n)=>{let l=e[s.priority]??9,i=e[n.priority]??9;return l-i});case"due":return[...t].sort((s,n)=>!s.due&&!n.due?0:s.due?n.due?s.due.localeCompare(n.due):-1:1);default:return t}}getFilterCounts(){let t=new Date,e=t.toISOString().slice(0,10),s=new Date(t);s.setDate(s.getDate()+1);let n=s.toISOString().slice(0,10),l=new Date(t);l.setDate(l.getDate()+7);let i=l.toISOString().slice(0,10);return{all:this.tasks.length,undone:this.tasks.filter(a=>!a.done).length,today:this.tasks.filter(a=>a.due===e).length,tomorrow:this.tasks.filter(a=>a.due===n).length,week:this.tasks.filter(a=>a.due>=e&&a.due<=i).length}}buildHTML(){let t=new Date().toISOString().slice(0,10),e=this.getFilterCounts(),s={default:"\u9ED8\u8BA4",priority:"\u4F18\u5148\u7EA7",due:"\u622A\u6B62\u65E5\u671F"};return`
      <div class="sl-grid">
        <div class="sl-card">
          <div class="sl-time-card">
            <div class="sl-clock" id="sl-clock">12:00<span class="sl-clock-seconds">:00</span></div>
            <p class="sl-date" id="sl-date"></p>
          </div>
        </div>

        <div class="sl-card sl-col-span-2">
          <div class="sl-card-header">
            <span class="sl-card-title">\u5FEB\u6377\u5165\u53E3</span>
            <span class="sl-card-badge">Quick</span>
          </div>
          <div class="sl-quick-actions">
            <button class="sl-action-btn" data-action="daily-note">
              <span class="sl-icon daily">\u{1F4DD}</span>
              \u6BCF\u65E5\u7B14\u8BB0
            </button>
            <button class="sl-action-btn" data-action="new-file">
              <span class="sl-icon task">\u{1F4C4}</span>
              \u65B0\u7B14\u8BB0
            </button>
            <button class="sl-action-btn" data-action="capture-idea">
              <span class="sl-icon idea">\u{1F4A1}</span>
              \u7075\u611F
            </button>
          </div>
        </div>

        <div class="sl-card sl-col-span-3">
          <div class="sl-card-header">
            <span class="sl-card-title">\u5F85\u529E\u6E05\u5355</span>
            <div class="sl-card-header-right">
              <select class="sl-file-select" id="sl-file-select">${this.buildFileOptions()}</select>
              <button class="sl-new-list-btn" id="sl-new-list-btn" title="\u65B0\u5EFA\u6E05\u5355">+</button>
            </div>
          </div>

          <div class="sl-add-task">
            <input type="text" id="sl-task-input" placeholder="\u8F93\u5165\u5F85\u529E\u4E8B\u9879..." maxlength="120" />
            <select id="sl-task-priority-select">
              <option value="medium">\u4E2D</option>
              <option value="high">\u9AD8</option>
              <option value="low">\u4F4E</option>
            </select>
            <input type="date" id="sl-task-due" value="${t}" />
            <button id="sl-add-task-btn">\u65B0\u589E</button>
          </div>

          <div class="sl-filter-bar">
            <button class="sl-filter-btn${this.activeFilter==="all"?" active":""}" data-filter="all">\u5168\u90E8 ${e.all}</button>
            <button class="sl-filter-btn${this.activeFilter==="undone"?" active":""}" data-filter="undone">\u672A\u5B8C\u6210 ${e.undone}</button>
            <button class="sl-filter-btn${this.activeFilter==="today"?" active":""}" data-filter="today">\u4ECA\u5929 ${e.today}</button>
            <button class="sl-filter-btn${this.activeFilter==="tomorrow"?" active":""}" data-filter="tomorrow">\u660E\u5929 ${e.tomorrow}</button>
            <button class="sl-filter-btn${this.activeFilter==="week"?" active":""}" data-filter="week">\u6700\u8FD17\u5929 ${e.week}</button>
            <span class="sl-filter-sep"></span>
            <button class="sl-sort-btn" id="sl-sort-btn" title="\u5207\u6362\u6392\u5E8F">\u6392\u5E8F: ${s[this.activeSort]} \u2195</button>
          </div>

          <ul class="sl-task-list" id="sl-task-list">
            ${this.renderTaskItems()}
          </ul>
        </div>
      </div>
    `}buildFileOptions(){let t=this.app.vault.getFiles().filter(e=>e.name.startsWith(I)&&e.name.endsWith(".md")&&!e.name.includes("archive")).map(e=>e.path);return t.length===0&&t.push(this.currentFile),t.map(e=>`<option value="${this.escapeHtml(e)}"${e===this.currentFile?" selected":""}>${this.escapeHtml(this.fileName(e))}</option>`).join("")}renderTaskItems(){let t=this.getFilteredTasks();return t.length===0?'<li class="sl-task-empty">\u6682\u65E0\u5F85\u529E\u4E8B\u9879</li>':t.map(e=>`
        <li class="sl-task-item${e.done?" done":""}" data-id="${e.id}">
          <span class="sl-task-checkbox">\u2713</span>
          <span class="sl-task-label">${this.escapeHtml(e.label)}</span>
          <span class="sl-task-meta">
            <span class="sl-task-due">${e.due}</span>
            <span class="sl-task-priority ${e.priority}">${this.priorityLabel(e.priority)}</span>
          </span>
          <span class="sl-task-edit" data-edit="${e.id}" title="\u7F16\u8F91">\u270E</span>
          <span class="sl-task-delete" data-delete="${e.id}" title="\u5220\u9664">\u2715</span>
        </li>`).join("")}renderFull(){let t=this.contentEl;t.empty(),t.innerHTML=this.buildHTML(),this.attachListeners()}async addTask(t,e,s){let n=`t${f++}`;this.tasks.push({id:n,label:t,priority:e,due:s,done:!1}),await this.saveTasksToFile(),this.refreshTaskList();let l=this.contentEl.querySelector("#sl-task-input");l&&(l.value="")}async toggleTask(t){let e=this.tasks.find(s=>s.id===t);e&&(e.done=!e.done,await this.saveTasksToFile(),e.done&&await this.archiveOldTasks(),this.refreshTaskList())}async deleteTask(t){this.tasks=this.tasks.filter(e=>e.id!==t),await this.saveTasksToFile(),this.refreshTaskList()}startEditTask(t){let e=this.tasks.find(i=>i.id===t);if(!e)return;let s=this.contentEl.querySelector(`.sl-task-item[data-id="${t}"]`);if(!s)return;let n=`
      <div class="sl-task-edit-form">
        <input type="text" class="sl-edit-input" value="${this.escapeHtml(e.label)}" maxlength="120" />
        <select class="sl-edit-priority">
          <option value="high"${e.priority==="high"?" selected":""}>\u9AD8</option>
          <option value="medium"${e.priority==="medium"?" selected":""}>\u4E2D</option>
          <option value="low"${e.priority==="low"?" selected":""}>\u4F4E</option>
        </select>
        <input type="date" class="sl-edit-due" value="${e.due}" />
        <button class="sl-edit-save" data-save="${t}">\u4FDD\u5B58</button>
        <button class="sl-edit-cancel" data-cancel="${t}">\u53D6\u6D88</button>
      </div>
    `;s.innerHTML=n;let l=s.querySelector(".sl-edit-input");l.focus(),l.select(),s.querySelector(".sl-edit-save")?.addEventListener("click",()=>this.saveEditTask(t)),s.querySelector(".sl-edit-cancel")?.addEventListener("click",()=>this.refreshTaskList()),l.addEventListener("keydown",i=>{i.key==="Enter"&&this.saveEditTask(t),i.key==="Escape"&&this.refreshTaskList()})}async saveEditTask(t){let e=this.tasks.find(a=>a.id===t);if(!e)return;let s=this.contentEl.querySelector(`.sl-task-item[data-id="${t}"]`);if(!s)return;let n=s.querySelector(".sl-edit-input"),l=s.querySelector(".sl-edit-priority"),i=s.querySelector(".sl-edit-due");e.label=n?.value.trim()||e.label,e.priority=l?.value??e.priority,e.due=i?.value??e.due,await this.saveTasksToFile(),this.refreshTaskList()}refreshTaskList(){let t=this.contentEl.querySelector("#sl-task-list");t&&(t.innerHTML=this.renderTaskItems(),this.attachTaskListeners()),this.refreshFilterBar()}refreshFilterBar(){let t=this.contentEl.querySelector(".sl-filter-bar");if(!t)return;let e=this.getFilterCounts();t.querySelectorAll(".sl-filter-btn").forEach(s=>{let n=s.dataset.filter;s.textContent=`${this.filterLabel(n)} ${e[n]}`})}filterLabel(t){return{all:"\u5168\u90E8",undone:"\u672A\u5B8C\u6210",today:"\u4ECA\u5929",tomorrow:"\u660E\u5929",week:"\u6700\u8FD17\u5929"}[t]}async openDailyNote(){let t=this.app.internalPlugins?.getPluginById?.("daily-notes");if(t?.instance?.openDailyNote)await t.instance.openDailyNote();else{let e=new Date().toISOString().slice(0,10).replace(/-/g,"");await this.createOrOpenFile(`daily-${e}.md`)}}async createFile(t){let e=new Date().toISOString().slice(0,10).replace(/-/g,"");await this.createOrOpenFile(`${t}-${e}.md`)}async createOrOpenFile(t){this.app.vault.getAbstractFileByPath(t)||await this.app.vault.create(t,""),await this.app.workspace.openLinkText(t,"",!1)}attachListeners(){this.attachTaskListeners();let t=this.contentEl.querySelector("#sl-task-input"),e=this.contentEl.querySelector("#sl-add-task-btn"),s=this.contentEl.querySelector("#sl-task-priority-select"),n=this.contentEl.querySelector("#sl-task-due"),l=()=>{let i=t?.value.trim();i&&this.addTask(i,s?.value??"medium",n?.value??"")};e?.addEventListener("click",l),t?.addEventListener("keydown",i=>{i.key==="Enter"&&l()}),this.contentEl.querySelector("#sl-file-select")?.addEventListener("change",i=>{let a=i.target.value;a&&this.switchFile(a)}),this.contentEl.querySelector("#sl-new-list-btn")?.addEventListener("click",()=>{new y(this.app,i=>{i.trim()&&this.createTaskFile(i.trim())}).open()}),this.contentEl.querySelector("#sl-sort-btn")?.addEventListener("click",()=>{let i=["default","priority","due"],a=i.indexOf(this.activeSort);this.activeSort=i[(a+1)%i.length],this.refreshTaskList();let o={default:"\u9ED8\u8BA4",priority:"\u4F18\u5148\u7EA7",due:"\u622A\u6B62\u65E5\u671F"},u=this.contentEl.querySelector("#sl-sort-btn");u&&(u.textContent=`\u6392\u5E8F: ${o[this.activeSort]} \u2195`)}),this.contentEl.querySelectorAll(".sl-filter-btn").forEach(i=>{i.addEventListener("click",()=>{let a=i.dataset.filter;this.activeFilter=a,this.contentEl.querySelectorAll(".sl-filter-btn").forEach(o=>o.classList.remove("active")),i.classList.add("active"),this.refreshTaskList()})}),this.contentEl.querySelectorAll(".sl-action-btn").forEach(i=>{i.addEventListener("click",async a=>{let o=a.currentTarget;switch(o.style.transform="scale(0.95)",setTimeout(()=>{o.style.transform=""},150),o.dataset.action){case"daily-note":await this.openDailyNote();break;case"new-file":await this.createFile("note");break;case"capture-idea":await this.createFile("idea");break}})}),this.contentEl.querySelectorAll(".sl-card").forEach(i=>{i.addEventListener("mousemove",function(a){let o=this.getBoundingClientRect(),u=(a.clientX-o.left)/o.width*100,T=(a.clientY-o.top)/o.height*100;this.style.setProperty("--mouse-x",u+"%"),this.style.setProperty("--mouse-y",T+"%")})})}attachTaskListeners(){this.contentEl.querySelectorAll(".sl-task-item").forEach(t=>{t.addEventListener("click",e=>{let s=e.target;if(s.closest(".sl-task-delete")||s.closest(".sl-task-edit"))return;let n=t.dataset.id;n&&(t.classList.toggle("done"),this.toggleTask(n))})}),this.contentEl.querySelectorAll(".sl-task-edit").forEach(t=>{t.addEventListener("click",e=>{e.stopPropagation();let s=t.dataset.edit;s&&this.startEditTask(s)})}),this.contentEl.querySelectorAll(".sl-task-delete").forEach(t=>{t.addEventListener("click",e=>{e.stopPropagation();let s=t.dataset.delete;s&&this.deleteTask(s)})})}updateTime(){let t=new Date,e=String(t.getHours()).padStart(2,"0"),s=String(t.getMinutes()).padStart(2,"0"),n=String(t.getSeconds()).padStart(2,"0"),l=this.contentEl.querySelector("#sl-clock");l&&(l.innerHTML=`${e}:${s}<span class="sl-clock-seconds">:${n}</span>`);let i=this.contentEl.querySelector("#sl-date");i&&(i.textContent=`${t.getFullYear()}\u5E74${t.getMonth()+1}\u6708${t.getDate()}\u65E5 ${$[t.getDay()]}`)}priorityLabel(t){return{high:"\u9AD8",medium:"\u4E2D",low:"\u4F4E"}[t]}escapeHtml(t){let e=document.createElement("div");return e.textContent=t,e.innerHTML}},y=class extends d.Modal{constructor(r,t){super(r),this.onSubmit=t}onOpen(){let{contentEl:r}=this;r.createEl("h3",{text:"\u65B0\u5EFA\u6E05\u5355"});let t="";new d.Setting(r).setName("\u6E05\u5355\u540D\u79F0").addText(e=>{e.setPlaceholder("\u4F8B\u5982: \u5DE5\u4F5C\u3001\u5B66\u4E60\u3001\u751F\u6D3B...").onChange(s=>{t=s}),e.inputEl.addEventListener("keydown",s=>{s.key==="Enter"&&(this.onSubmit(t),this.close())}),setTimeout(()=>e.inputEl.focus(),10)}),new d.Setting(r).addButton(e=>e.setButtonText("\u53D6\u6D88").onClick(()=>this.close())).addButton(e=>e.setButtonText("\u521B\u5EFA").setCta().onClick(()=>{this.onSubmit(t),this.close()}))}onClose(){this.contentEl.empty()}};var k=class extends g.Plugin{async onload(){this.registerView(h,r=>new p(r,this)),this.addRibbonIcon("layout-dashboard","\u6253\u5F00 Sideloom",()=>{this.activateView()}),this.addCommand({id:"open-sideloom-dashboard",name:"\u6253\u5F00\u4EEA\u8868\u76D8",callback:()=>this.activateView()}),this.app.workspace.onLayoutReady(()=>{this.activateView()})}async activateView(){let{workspace:r}=this.app,t=r.getLeavesOfType(h);if(t.length>0){r.revealLeaf(t[0]);return}let e=r.getLeaf(!0);e&&(await e.setViewState({type:h,active:!0}),r.revealLeaf(e))}onunload(){}};
