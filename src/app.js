import "./ui/styles.css";
import { layout, labels, tools, button } from "./ui/layout.js";
import { icon, shapeIcon, shapeNames } from "./ui/icons.js";
import { PaintDocument, createLayer, samplingMode, drawObject, drawLayer, id, snapQuarterTurn } from "./core/document.js";
import { canvas, cloneCanvas, bmpBytes, colorKey } from "./core/raster.js";
import { serialize, deserialize, imageCanvas } from "./core/project.js";
import { resample } from "./core/resample.js";
import { Editor, selectionBounds, axisBounds } from "./ui/editor.js";
import { Library } from "./ui/library.js";
import { TextEditor } from "./ui/text.js";
import { LetteringEditor } from "./ui/lettering.js";
import { nearestZoom, stepZoom, zoomLevels } from "./core/zoom.js";
import { refreshEditable } from "./core/editable.js";
import { editColors } from "./ui/colors.js";
import {extraActions,defaultShiftShortcuts,numberKey} from './core/shortcuts.js';
import { foregroundPixels } from "./core/alpha.js";
const defaultPrefs = {
  assetsOpen: true,
  layersOpen: true,
  layersWidth: 0, // Zero keeps the responsive default until the divider is dragged.
  thumbSize: 96,
  assetList: false,
  category: "all",
  assetOwnLayer: true,
  dropName: true, dropFolder: false,
  aspectLock: true,
  transparentSelection: false,
  handWobble:false,
  showShapeShortcuts:false,
  rulers: true,
  statusBar: true,
  grid: false,
  zoom: 1,
  fillTolerance: 0,
  shortcuts: [
    "select",
    "free",
    "brush",
    "pencil",
    "fill",
    "text",
    "shape",
    "dropper",
    "transparent",
    "move",
  ],
  smoothPreview: true,
  selectionMode: "paint",
  growCanvasOnPaste: true,
  assetsWidth: 280,
  categoriesHeight: 246,
  textStyle: {},
  letteringStyle: {},letteringSamples:null,
  toolWidths: {},
  favoriteFonts: [],
  customColors: [],
  paletteColors: [],
  paletteNext: 0,
  layerTransparencyMode: "color2",
  keepExportTransparency:true,
  shiftShortcuts:defaultShiftShortcuts,
  wandTolerance:0,wandContiguous:true,wandMerged:false,wandMode:"new",
};
export class PaintPlus {
  constructor() {
    this.doc = new PaintDocument(731, 411, () => this.changedUI());
    this.doc.layerTransparency=this.prefs?.layerTransparencyMode||'color2';
    this.color1 = "#1847f1";
    this.color2 = "#ffffff";
    this.activeColor = 1;
    this.color1Transparent=false;this.color2Transparent=false;this.dropperReturnTool="brush";
    this.toolWidths = {};
    this.strokeOverrides = new Map();
    this.tool = "select";
    this.brush = "round";
    this.shape = "rectangle";
    this.outline = "solid";
    this.shapeFill = "none";
    this.zoom = 1;
    this.busy = false;
    this.currentFile = null;
    this.outputHandle = null;
    this.clipboard = null;
    this.fileName = "Untitled";
    this.modalCleanup = null;
    this.renderLayersPending = false;
    this.persistChain = Promise.resolve();
  }
  async init() {
    window.desktop?.onSaveBeforeClose(async () => {
      try {
        await this.save(false, "paintplus");
        window.desktop.closeAfterSave(!this.doc.dirty);
      } catch (e) {
        this.toast(e.message);
      }
    });
    let settings = {};
    try {
      settings = window.desktop
        ? await window.desktop.getSettings()
        : JSON.parse(localStorage.getItem("paintplus-settings") || "{}");
    } catch {}
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) settings = {};
    this.settings = settings;
    this.prefs = { ...defaultPrefs };
    for (const [key, value] of Object.entries(settings.preferences || {})) {
      if (typeof value === typeof defaultPrefs[key] && !Array.isArray(value) && (typeof value !== "number" || Number.isFinite(value))) this.prefs[key] = value;
    }
    const pins=settings.preferences?.shapeShortcuts;
    this.prefs.shapeShortcuts = Array.isArray(pins) && pins.length===2 &&
      pins[0]!==pins[1] && pins.every(name=>shapeNames.includes(name)) ? [...pins] : ['line','rectangle'];
    const savedShortcuts = settings.preferences?.shortcuts;
    this.prefs.shortcuts = Array.isArray(savedShortcuts) ? savedShortcuts.map(tool => tool === "crop" ? "transparent" : tool) : null;
    this.prefs.shortcuts =
      Array.isArray(this.prefs.shortcuts) && this.prefs.shortcuts.length === 10 && this.prefs.shortcuts.every(tool => tools.includes(tool)||Object.hasOwn(extraActions,tool))
        ? this.prefs.shortcuts
        : [...defaultPrefs.shortcuts];
    this.prefs.favoriteFonts = Array.isArray(settings.preferences?.favoriteFonts) ? settings.preferences.favoriteFonts.filter(font => typeof font === 'string' && font.length < 100).slice(0,200) : [];
    this.prefs.customColors = Array.isArray(settings.preferences?.customColors) ? settings.preferences.customColors.filter(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)).slice(0,16) : [];
    this.prefs.paletteColors=Array(10).fill(null);this.prefs.paletteNext=0;
    const shifted=settings.preferences?.shiftShortcuts;
    this.prefs.shiftShortcuts=Array.isArray(shifted)&&shifted.length===10&&shifted.every(action=>tools.includes(action)||Object.hasOwn(extraActions,action))?[...shifted]:[...defaultShiftShortcuts];
    this.prefs.wandTolerance=Math.max(0,Math.min(255,this.prefs.wandTolerance));
    if(!['new','add','subtract','intersect'].includes(this.prefs.wandMode))this.prefs.wandMode='new';
    if(!['alpha','color2'].includes(this.prefs.layerTransparencyMode))this.prefs.layerTransparencyMode='color2';
    this.doc.layerTransparency=this.prefs.layerTransparencyMode;
    this.toolWidths = Object.fromEntries(Object.entries(this.prefs.toolWidths || {}).filter(([key,value]) => typeof key === 'string' && Number.isInteger(value) && value >= 1 && value <= 256));
    this.zoom = nearestZoom(this.prefs.zoom);
    document.querySelector("#app").innerHTML = layout();
    this.editor = new Editor(this);
    this.library = new Library(this, settings);
    this.selectionOrigin = "select";
    await Promise.all(['Caveat','Inter','Lora','Merriweather','Pacifico','Roboto Mono'].map(name => document.fonts.load('16px "PaintPlus ' + name + '"')));
    await document.fonts.load('16px "Grade Wobble"');
    this.textEditor = new TextEditor(this);
    this.letteringEditor = new LetteringEditor(this);
    this.bind();
    this.renderShapeShortcuts();
    this.applyPrefs();
    this.changedUI();
    window.desktop?.onProject(async file => {
      try {
        await this.openDesktopFile(file);
        if(file.sessionFolder)this.setSessionFolder(file.sessionFolder);
      } catch (e) {
        this.toast(e.message);
      }
    });
    return this;
  }
  widthKey() {
    const shape = this.doc?.selectedObjects.find(object => object.type === 'shape');
    if (shape) return 'shape:' + shape.shapeName;
    return this.tool === 'shape' ? 'shape:' + this.shape : this.tool === 'brush' ? 'brush:' + this.brush : this.tool || 'other';
  }
  get width() {
    const selected = this.doc?.selectedObjects.find(object => object.type === 'shape');
    return selected?.shapeStyle.width ?? this.toolWidths?.[this.widthKey()] ?? (this.tool === 'pencil' ? 1 : 4);
  }
  set width(value) {
    this.toolWidths ||= {};this.toolWidths[this.widthKey()] = Math.max(1,Math.min(256,Math.round(value)));
    if (this.prefs) this.prefs.toolWidths = { ...this.toolWidths };
  }
  sessionKey(objects = this.doc.selectedObjects) { return objects.map(object => object.id).sort().join(','); }
  updateSession(command, after = this.doc.metadata()) {
    command.after = after;command.resources = [...new Set([...this.doc.resources(command.before), ...this.doc.resources(after)])];
    this.doc.history.redoStack = [];this.doc.history.trim();this.doc.changed();
  }
  recordTransform(before, label) {
    before=this.doc.consumeSelectionBefore(before);
    const key = this.sessionKey(), previous = this.doc.history.undoStack.at(-1);
    if (previous?.sessionOpen && previous.sessionKey === key) this.updateSession(previous);
    else {
      const command = { label, before, after: this.doc.metadata(), sessionKey: key, sessionOpen: true };
      command.resources = [...new Set([...this.doc.resources(before), ...this.doc.resources(command.after)])];
      command.undo = () => this.doc.restore(command.before);command.redo = () => this.doc.restore(command.after);
      this.doc.history.push(command);this.doc.changed();
    }
  }
  coalesceCommit(previous) {
    if (previous?.sessionOpen && this.doc.history.undoStack.at(-2) === previous) {
      this.doc.history.undoStack.pop();this.updateSession(previous);previous.sessionOpen = false;
    }
  }
  closeObjectSession() { const previous = this.doc.history.undoStack.at(-1);if (previous) previous.sessionOpen = false; }
  restoreStrokeWidths() {
    for (const object of this.doc.objects) if (object.type === 'shape' && this.strokeOverrides.has(object.id) && object.shapeStyle.width !== this.strokeOverrides.get(object.id)) {
      const candidate = {...object, shapeStyle: {...object.shapeStyle, width: this.strokeOverrides.get(object.id)}};
      this.doc.assertAllocation(object.width*object.height*12);refreshEditable(candidate);Object.assign(object,candidate);
    }
  }
  escape(s) {
    return String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  }
  toast(message, duration = 3600) {
    const el = document.querySelector("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove("show"), duration);
  }
  async persist(patch) {
    this.settings = { ...this.settings, ...patch };
    this.persistChain = this.persistChain
      .catch(() => {})
      .then(async () => {
        try {
          if (window.desktop) await window.desktop.saveSettings(patch);
          else
            localStorage.setItem(
              "paintplus-settings",
              JSON.stringify(this.settings),
            );
        } catch (e) {
          this.toast("Could not save settings: " + e.message);
        }
      });
    return this.persistChain;
  }
  savePrefs() {
    const {paletteColors,paletteNext,...preferences}=this.prefs;return this.persist({ preferences });
  }
  changedUI() {
    if (!this.editor) return;
    this.doc.color2=this.color2;this.doc.color2Transparent=this.color2Transparent;this.doc.invalidateLayers();
    document.querySelector('#layer-color2-transparency').checked=this.doc.layerTransparency==='color2';
    document.querySelector('#layer-own-assets').checked=this.prefs.assetOwnLayer;
    if (this.doc.history.droppedOperation) {
      this.doc.history.droppedOperation = null;
      this.toast("This operation was too large to keep in undo history.", 7000);
    }
    this.editor.requestRender();
    this.updateTools();
    this.updateTitle();
    const list=document.querySelector('#layer-list'),ids=[...this.doc.layers].reverse().map(layer=>layer.id);
    const rows=list?[...list.querySelectorAll('.layer-row')]:[];
    if(list&&(rows.length!==ids.length||ids.some((id,index)=>rows[index]?.dataset.id!==id)))this.updateLayers();
    if (!this.renderLayersPending) {
      this.renderLayersPending = true;
      setTimeout(() => {
        this.renderLayersPending = false;
        this.updateLayers();
      }, 80);
    }
    window.desktop?.setDirty(this.doc.dirty);
  }
  updateTitle() {
    document.querySelector("#window-title").textContent =
      this.fileName + (this.doc.dirty ? " *" : "") + " — PaintPlus";
    document.title = this.fileName + " — PaintPlus";
  }
  updateTools() {
    document.querySelector('.wand-options').classList.toggle('hidden',this.tool!=='wand'||!this.doc.selectedObjects.length||this.editor.wandSelection?.doc!==this.doc||!this.editor.wandSelection.ids.every(id=>this.doc.selected.includes(id)));
    document
      .querySelectorAll(".tool-button")
      .forEach((b) =>
        b.classList.toggle(
          "selected",
          b.dataset.action === "tool:" + this.tool,
        ),
      );
    document
      .querySelector(".brush-button")
      .classList.toggle("selected", this.tool === "brush");
    document
      .querySelectorAll("[data-shape]")
      .forEach((b) =>
        b.classList.toggle(
          "selected",
          this.tool === "shape" && b.dataset.shape === this.shape,
        ),
      );
    document.querySelector("#width-label").textContent = String(this.width);
    document.querySelector(".line-sample").style.setProperty("--current-stroke", Math.min(18, this.width) + "px");
    document.querySelector(".line-sample").style.setProperty("--circle-size", Math.min(30, this.width) + "px");
    document.querySelector("[data-action=undo]").disabled =
      !this.doc.history.undoStack.length;
    document.querySelector("[data-action=redo]").disabled =
      !this.doc.history.redoStack.length;
    this.editor?.updateCursor(this.editor.hover);
    const shape = this.doc.selectedObjects.find(o => o.type === 'shape');
    const handActive=shape?['handLine','handCurve'].includes(shape.shapeName):this.tool==='shape'&&['handLine','handCurve'].includes(this.shape);document.querySelector('.hand-wobble').classList.toggle('hidden',!handActive);document.querySelector('#hand-wobble').checked=shape?.shapeStyle.handWobble??this.prefs.handWobble;
    const shapeActive = this.tool==='shape' || !!shape || !!this.editor.pendingShape || this.editor.drag?.type === 'shape';
    document.querySelector('.shapes-group').classList.toggle('inactive',!shapeActive);
    document.querySelector('#outline').disabled = !shapeActive;
    document.querySelector('#shape-fill').disabled = !shapeActive;
    document.querySelector('.shape-options').classList.toggle('enabled',shapeActive);
    document.querySelector('#selection-transparent').checked = this.prefs.transparentSelection;
    document.querySelector('[data-tab=text]').classList.toggle('hidden', !this.textEditor.active && !this.doc.selectedObjects.some(o => o.type === 'text'));
    document.querySelector('.line-sample').classList.toggle('round-sample', ['pencil','brush'].includes(this.tool));
    this.textEditor?.syncControls();
    this.letteringEditor?.syncControls();
    document.querySelector("[data-tab=lettering]").classList.toggle("hidden",!this.letteringEditor?.active&&!this.doc.selectedObjects.some(o=>o.type==='lettering'));
    this.updateColors();
  }
  updateColors() {
    for(const chip of document.querySelectorAll('.palette [data-palette-slot]')){
      const index=Number(chip.dataset.paletteSlot),color=this.prefs.paletteColors?.[index];chip.classList.toggle('empty-color',!color);
      if(color){chip.dataset.color=color;chip.style.setProperty('--chip',color);chip.title=color;chip.setAttribute('aria-label',`Custom palette color ${index+1}: ${color}`);}
      else{delete chip.dataset.color;chip.style.setProperty('--chip','#f4f5f7');chip.title='Choose a custom color';chip.setAttribute('aria-label',`Empty custom color ${index+1}`);}
    }
    for(const slot of [1,2]){const swatch=document.querySelector('#color'+slot+'-swatch');swatch.style.background=this['color'+slot+'Transparent']?'':this['color'+slot];swatch.classList.toggle('checkerboard',this['color'+slot+'Transparent']);swatch.setAttribute('aria-label',this['color'+slot+'Transparent']?'Transparent paint':this['color'+slot]);}
    document
      .querySelector("[data-action=color1]")
      .classList.toggle("selected", this.activeColor === 1);
    document
      .querySelector("[data-action=color2]")
      .classList.toggle("selected", this.activeColor === 2);
  }
  switchTab(tab) {
    if(tab!=='text')this.textEditor?.hideFontMenu();
    const colors = document.querySelector('.colors-group');
    if (tab === 'text') document.querySelector('#text-color-slot').append(colors);
    else if(tab==='lettering')document.querySelector('#lettering-color-slot').append(colors);
    else document.querySelector('#home-ribbon').insertBefore(colors, document.querySelector('.extra-group'));
    for (const button of document.querySelectorAll('[data-tab]')) button.classList.toggle('active', button.dataset.tab === tab);
    for (const name of ['home','text','lettering']) document.querySelector('#' + name + '-ribbon').classList.toggle('hidden', name !== tab);
    this.editor.requestRender();
  }
  toggleTransparency(value = !this.prefs.transparentSelection) {
    this.prefs.transparentSelection = value;
    const selected = this.doc.selectedObjects.filter(o => !['shape','text'].includes(o.type));
    if (selected.length && this.selectedEditable()) this.doc.action('Selection transparency', () => {
      for (const object of selected) object.transparentColor = value && !this.color2Transparent ? this.color2 : null;
    });
    this.savePrefs();this.changedUI();
  }
  finishSelection() {
    const tool=this.tool;
    this.textEditor?.finish();this.letteringEditor?.finish();
    if(this.doc.selectionUnchanged()){this.doc.cancelTransientSelection();this.editor.wandSelection=null;this.doc.selected=[];this.doc.selectedLayers=[];this.closeObjectSession();this.changedUI();return;}
    const previous = this.doc.history.undoStack.at(-1);
    const objects = [...this.doc.selectedObjects];
    this.doc.assertAllocation(this.doc.layers.filter(layer => layer.objects.some(o => objects.includes(o))).length * this.doc.width * this.doc.height * 4);
    const transient=this.doc.transientSelection,hadTransaction=this.doc.inTransaction;
    // Confirming/deselecting is a representation change, not a separate undo step.
    this.doc.inTransaction=true;
    try { if (objects.length && this.selectedEditable()) this.doc.action('Commit selection', () => {
      for (const layer of [...this.doc.layers]) {
        const committing = layer.objects.filter(o => objects.includes(o));
        if (!committing.length) continue;
        // An opaque base cannot retain a cutout's alpha. Keep the two surfaces separate.
        let target=layer;
        if(committing.some(object=>object.aiCutout)){
          target=createLayer(this.doc.width,this.doc.height,"Cutout");
          target.aiCutout=true;
          if(this.doc.layerKey(layer))layer.canvas=this.doc.commitSurface(layer);
          this.doc.layers.splice(this.doc.layers.indexOf(layer)+1,0,target);
          this.doc.activeLayerId=target.id;
        }else layer.canvas = this.doc.commitSurface(layer);
        for (const object of committing) drawObject(target.canvas.getContext('2d'), object,true,this.doc.layerKey(layer));
        layer.objects = layer.objects.filter(o => !committing.includes(o));
      }
      this.doc.selected = [];
    }); } finally {this.doc.inTransaction=hadTransaction;}
    if(previous?.sessionOpen&&previous.sessionKey===objects.map(object=>object.id).sort().join(','))this.updateSession(previous);
    else if(transient){const before=transient.before;this.recordTransform(before,'Edit selected pixels');}
    this.closeObjectSession();this.doc.selectedLayers=[];
    this.doc.selected = [];this.editor.wandSelection=null;this.tool = tool==='move'?(this.selectionOrigin||'select'):tool;this.changedUI();
  }
  updateShapeStyle(patch = {}, history = true) {
    if (this.editor.pendingShape) this.editor.pendingShape.options = {...this.editor.pendingShape.options, ...patch};
    const objects = this.doc.selectedObjects.filter(object => object.type === 'shape'), previous = this.doc.history.undoStack.at(-1);
    const apply = () => { for (const object of objects) { this.doc.assertAllocation(object.width*object.height*12);const candidate = {...object,shapeStyle:{...object.shapeStyle,...patch}};refreshEditable(candidate);Object.assign(object,candidate); } };
    if (objects.length && this.selectedEditable()) {
      if (!history || previous?.sessionOpen && previous.sessionKey === this.sessionKey()) { apply();if(previous?.sessionOpen && previous.sessionKey === this.sessionKey())this.updateSession(previous);else this.doc.changed(); }
      else this.doc.action('Format shape',apply);
    }
    this.changedUI();
  }
  setStrokeWidth(width) {
    this.width = Math.max(1,Math.min(256,Math.round(width)));
    const selectedWidth = this.toolWidths[this.widthKey()];
    for(const object of this.doc.selectedObjects) if(object.type === 'shape')this.strokeOverrides.set(object.id,selectedWidth);
    this.updateShapeStyle({width:selectedWidth},false);this.savePrefs();
  }
  paintColor(slot){return this['color'+slot+'Transparent']?'transparent':this['color'+slot];}
  choosePaintColor(color,slot=this.activeColor){this['color'+slot+'Transparent']=color==='transparent';if(color!=='transparent')this['color'+slot]=color;this.colorChanged(slot);}
  colorChanged(slot = this.activeColor) {
    this.updateColors();this.updateShapeStyle(slot === 1 ? { color: this.paintColor(1) } : { background: this.paintColor(2) });
    if(slot===2){this.doc.color2=this.color2;this.doc.changed();}
    if(slot===1&&this.doc.selectedObjects.some(o=>o.type==='lettering'))this.letteringEditor.changeStyle({ink:this.paintColor(1)});
    if (this.doc.selectedObjects.some(o => o.type === 'text')) this.textEditor.changeStyle(slot === 1 ? { textColor: this.paintColor(1) } : { background: this.color2 }, slot === 2 ? object => !object.backgroundMode || object.backgroundMode === 'color2' : null);
  }
  deleteLayer(layer = this.doc.activeLayer) {
    if (layer.locked) throw new Error('Unlock this layer before deleting it.');
    if (this.doc.layers.length === 1) this.doc.assertAllocation(this.doc.width * this.doc.height * 4);
    this.doc.action('Delete layer', () => {
      this.doc.layers = this.doc.layers.filter(l => l.id !== layer.id);
      if (!this.doc.layers.length) this.doc.layers.push(createLayer(this.doc.width, this.doc.height, 'Background', this.color2));
      this.doc.activeLayerId = this.doc.layers.at(-1).id;this.doc.selected = [];
    });
    this.changedUI();
  }
  async setTool(tool,options={}) {
    if(tool==='move')tool=this.selectionOrigin||'select';
    if(tool==='transparent'){this.toggleTransparency();return;}
    if(!tools.includes(tool))return;
    const previous=this.tool;
    if(this.editor.drag)this.editor.finishDrag();
    this.editor.finishPending();
    if(!options.preserveSelection){this.finishSelection();this.doc.selected=[];this.editor.wandSelection=null;}
    if(tool==='dropper'&&previous!=='dropper')this.dropperReturnTool=previous;
    if(['select','free','wand'].includes(tool)){this.selectionOrigin=tool;this.editor.groupRegionArmed=!!this.doc.editGroupId;}
    this.tool=tool;
    this.switchTab(tool==='text'&&this.textEditor.active?'text':tool==='lettering'&&this.letteringEditor.active?'lettering':'home');
    this.updateTools();this.editor.requestRender();
  }
  runShortcut(action){
    if(tools.includes(action))return this.setTool(action);
    if(action==='flip-h'||action==='flip-v')return this.flip(action==='flip-h'?'H':'V');
    if(action==='rotate-left'||action==='rotate-right')return this.rotate(action==='rotate-left'?-90:90);
    if(action==='toggle-asset-layer'){this.prefs.assetOwnLayer=!this.prefs.assetOwnLayer;this.savePrefs();this.changedUI();return;}
    if(action==='deselect'){this.finishSelection();return;}
    if(action==='select-all'){this.selectAll();return;}
    if(action!=='none')return this.action(action);
  }
  applyPrefs() {
    for (const [key, panel, tab] of [
      ["assetsOpen", "assets-panel", "assets-tab"],
      ["layersOpen", "layers-panel", "layers-tab"],
    ]) {
      document
        .getElementById(panel)
        .classList.toggle("hidden", !this.prefs[key]);
      document.getElementById(tab).classList.toggle("hidden", this.prefs[key]);
    }
    document
      .querySelector("#workspace")
      .classList.toggle("no-rulers", !this.prefs.rulers);
    document.querySelector("#statusbar").classList.toggle("hidden",!this.prefs.statusBar);
    document.querySelector("#thumb-size").value = this.prefs.thumbSize;
    document.querySelector('#assets-panel').style.width = Math.max(180, Math.min(600, this.prefs.assetsWidth)) + 'px';
    document.querySelector('#categories').style.height = Math.max(65, Math.min(650, this.prefs.categoriesHeight)) + 'px';
    document.querySelector('#assets-width-splitter').classList.toggle('hidden', !this.prefs.assetsOpen);
    this.applyLayersWidth(this.prefs.layersWidth);
    this.updateShortcutTable();
    this.editor.requestRender();
  }
  applyLayersWidth(width) {
    const panel=document.getElementById('layers-panel');
    this.prefs.layersWidth=width===0?0:Math.round(Math.max(115,Math.min(420,width)));
    panel.style.width=this.prefs.layersWidth?this.prefs.layersWidth+'px':'';
  }
  bindLayersWidth() {
    const panel=document.getElementById('layers-panel');
    const divider=document.getElementById('layers-width-splitter');
    divider.setAttribute('aria-valuemin','115');
    divider.setAttribute('aria-valuemax','420');
    new ResizeObserver(()=>{
      if(panel.offsetWidth)divider.setAttribute('aria-valuenow',panel.offsetWidth);
    }).observe(panel);
    divider.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      event.preventDefault();
      const start=event.clientX, width=panel.offsetWidth;
      divider.setPointerCapture(event.pointerId);
      divider.onpointermove=move=>this.applyLayersWidth(Math.max(1,width+start-move.clientX));
      divider.onlostpointercapture=()=>{
        divider.onpointermove=null;
        this.savePrefs();
      };
    });
    divider.addEventListener('dblclick',()=>{this.applyLayersWidth(0);this.savePrefs();});
    divider.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      event.stopPropagation();
      this.applyLayersWidth(event.key==='Home'?115:event.key==='End'?420:panel.offsetWidth+(event.key==='ArrowLeft'?10:-10));
      this.savePrefs();
    });
  }
  updateShortcutTable() {
    const shifted=!!this.shiftShortcutsActive,mapping=shifted?this.prefs.shiftShortcuts:this.prefs.shortcuts;
    document.getElementById('shortcut-heading').dataset.compact=shifted?'Shift + 0–9':'0–9 · Hold Shift';
    document.getElementById('shortcut-heading').textContent=shifted?'Shift + number shortcuts':'Number shortcuts · hold Shift for more';
    document.querySelector('#shortcut-table').innerHTML=mapping.map((action,i)=>`<div class="shortcut-cell" title="${this.escape(extraActions[action]||labels[action]||action)}"><b>${shifted?'⇧':''}${i}</b><span>${this.escape(extraActions[action]||labels[action]||action)}</span></div>`).join('');
  }
  shapeLabel(name) {
    const labels={handLine:'Pointing hand line',handCurve:'Pointing hand curve',rounded:'Rounded rectangle',
      star4:'Four-point star',star5:'Five-point star',star6:'Six-point star'};
    return labels[name] || name.replace(/([A-Z])/g,' $1').replace(/^./, c=>c.toUpperCase());
  }
  renderShapeShortcuts() {
    const grid=document.querySelector('.tool-grid');
    grid.querySelectorAll('.pinned-shape').forEach(button=>button.remove());
    grid.closest('.tools-group').classList.toggle('has-pins',this.prefs.showShapeShortcuts);
    if(!this.prefs.showShapeShortcuts)return;
    for(const shape of this.prefs.shapeShortcuts){
      const pin=document.createElement('button');
      pin.className='pinned-shape';
      pin.dataset.shape=shape;
      pin.title=this.shapeLabel(shape);
      pin.setAttribute('aria-label',pin.title);
      pin.innerHTML=shapeIcon(shape);
      grid.append(pin);
    }
  }
  shapeShortcutDialog() {
    const pins=[...this.prefs.shapeShortcuts];
    const slots=['Top','Bottom'].map(label=>`<button aria-label="${label} shape"></button>`).join('');
    const choices=[...document.querySelectorAll('#shapes-popup [data-shape]')].map(button=>{
      const name=button.dataset.shape;
      return `<button data-pin="${name}" title="${this.shapeLabel(name)}" aria-label="${this.shapeLabel(name)}">${shapeIcon(name)}</button>`;
    }).join('');
    const rows=`<div class="pin-slots">${slots}</div><div class="pin-grid">${choices}</div>`;
    const apply=async enabled=>{
      this.prefs.showShapeShortcuts=enabled;
      if(enabled)this.prefs.shapeShortcuts=pins;
      this.renderShapeShortcuts();
      this.updateTools();
      this.closeDialog();
      await this.savePrefs();
    };
    const dialog=this.dialog('Shape shortcuts',`<p>Choose a slot, then click a shape.</p>${rows}`,[
      ...(this.prefs.showShapeShortcuts?[{label:'Remove column',run:()=>apply(false)}]:[]),
      {label:'Cancel',run:()=>this.closeDialog()},
      {label:this.prefs.showShapeShortcuts?'Save changes':'Add column',primary:true,run:()=>apply(true)}
    ]);
    const fields=[...dialog.querySelectorAll('.pin-slots button')];
    let active=0;
    const refresh=()=>{
      fields.forEach((field,i)=>{
        field.innerHTML=shapeIcon(pins[i])+`<span>${i?'Bottom':'Top'}<strong>${this.shapeLabel(pins[i])}</strong></span>`;
        field.setAttribute('aria-pressed',String(i===active));
      });
      for(const button of dialog.querySelectorAll('[data-pin]')){
        button.setAttribute('aria-pressed',String(button.dataset.pin===pins[active]));
        button.classList.toggle('other-pin',button.dataset.pin===pins[1-active]);
      }
    };
    fields.forEach((field,i)=>field.onclick=()=>{active=i;refresh();});
    for(const button of dialog.querySelectorAll('[data-pin]'))button.onclick=()=>{
      if(pins[1-active]===button.dataset.pin)pins[1-active]=pins[active];
      pins[active]=button.dataset.pin;
      active=1-active;refresh();
    };
    refresh();
  }
  bindRepeat(button) {
    let timer,repeated=false;
    const stop=()=>clearTimeout(timer);
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      stop();repeated=false;
      button.setPointerCapture(event.pointerId);
      const repeat=()=>{
        if(!button.isConnected||button.disabled||!button.hasPointerCapture(event.pointerId))return;
        repeated=true;button.click();timer=setTimeout(repeat,85);
      };
      timer=setTimeout(repeat,450);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,stop);
    window.addEventListener('blur',stop);
    button.addEventListener('click',event=>{
      if(repeated&&event.detail){event.preventDefault();event.stopImmediatePropagation();}
    },true);
  }
  bind() {
    this.prefs.wandMode='new';
    for(const field of document.querySelectorAll('#wand-tolerance,.speech-options input[type=number],#text-size')){
      const wrap=document.createElement('span');
      wrap.className='steps';
      const target=field.closest('.font-size-combo')||field;
      target.replaceWith(wrap);
      for(const delta of [-1,1]){
        const step=document.createElement('button');
        step.textContent=delta<0?'−':'+';
        step.title=(delta<0?'Decrease ':'Increase ')+field.ariaLabel;
        step.onpointerdown=e=>e.preventDefault();
        step.onclick=e=>{
          e.preventDefault();
          if(field.disabled)return;
          if(field.id==='text-size'){
            const sizes=[...this.textEditor.sizes];
            const next=(delta<0?sizes.reverse():sizes).find(size=>delta*(size-Number(field.value))>0);
            if(!next)return;
            field.value=next;
          }else if(delta<0)field.stepDown();else field.stepUp();
          field.dispatchEvent(new Event('input',{bubbles:true}));
          field.dispatchEvent(new Event('change',{bubbles:true}));
          if(field.id==='text-size')this.textEditor.focusText();
        };
        wrap.append(step);
        if(delta<0)wrap.append(target);
      }
    }
    for(const button of document.querySelectorAll('.steps button:not(#text-size-toggle),button.zoom-step'))this.bindRepeat(button);
    document.addEventListener("click", (e) => {
      const action = e.target.closest("[data-action]");
      if (action) {
        this.action(action.dataset.action, action).catch((err) =>
          this.toast(err.message),
        );
      }
      const shape = e.target.closest("[data-shape]");
      if (shape) {
        document.querySelector('#shapes-popup').hidePopover();
        this.shape = shape.dataset.shape;
        this.setTool("shape");
      }
      const empty=e.target.closest('.palette .custom-color-slot:not([data-color])');if(empty){this.paletteTarget=Number(empty.dataset.paletteSlot);this.colorDialog();}
      const color = e.target.closest("[data-color]");
      if (color) {
        this.paletteTarget=color.dataset.paletteSlot!==undefined?Number(color.dataset.paletteSlot):null;
        this.choosePaintColor(color.dataset.color,1);
      }
      const tab = e.target.closest("[data-tab]");
      if (tab) this.switchTab(tab.dataset.tab);
      if (!e.target.closest("#menu") && !e.target.closest("[data-action]"))
        this.closeMenu();
    });
    document.querySelector('.palette').addEventListener('contextmenu',event=>{
      const chip=event.target.closest('.color-chip,.paint-choice');if(!chip)return;event.preventDefault();
      this.paletteTarget=chip.dataset.paletteSlot!==undefined?Number(chip.dataset.paletteSlot):null;
      if(chip.dataset.color){this.choosePaintColor(chip.dataset.color,2);}else {const active=this.activeColor;this.activeColor=2;this.colorDialog();this.activeColor=active;}
    });
    document.querySelector("#outline").onchange = (e) => { this.outline = e.target.value;this.updateShapeStyle({ outline: this.outline }); };
    document.querySelector("#shape-fill").onchange = (e) => { this.shapeFill = e.target.value;this.updateShapeStyle({ fill: this.shapeFill }); };
    document.querySelector("#selection-transparent").onchange = e => this.toggleTransparency(e.target.checked);
    document.querySelector("#filename").oninput = (e) => {
      this.fileName = e.target.value || "Untitled";
      this.updateTitle();
    };
    document.querySelector("#filename").onkeydown = (e) => {
      if (e.key === "Enter") this.quickSave();
    };
    document.querySelector("#zoom-slider").oninput = (e) =>
      this.editor.setZoom(zoomLevels[Number(e.target.value)]);
    document.querySelector("#color-picker").oninput = (e) => {
      if (this.activeColor === 1) this.color1 = e.target.value;
      else this.color2 = e.target.value;
      this.colorChanged();
    };
    document.querySelector("#open-input").onchange = async (e) => {
      const file = e.target.files[0];
      if (file) await this.openBrowserFile(file);
      e.target.value = "";
    };
    document.querySelector("#asset-input").onchange = async (e) => {
      const images = [];
      for (const f of e.target.files) {
        if (!f.type.startsWith("image/")) continue;
        images.push({
          name: f.name.replace(/\.[^.]+$/, ""),
          url: await this.fileURL(f),
        });
      }
      await this.library.addFiles(images);
      e.target.value = "";
      e.target.removeAttribute("webkitdirectory");
    };
    for(const bar of document.querySelectorAll('.titlebar,.tabs,.ribbon')) bar.addEventListener('wheel',event=>{
      if(!event.deltaY)return;event.preventDefault();
      const tabs=[...document.querySelectorAll('[data-tab]:not(.hidden)')],index=tabs.findIndex(tab=>tab.classList.contains('active')),next=Math.max(0,Math.min(tabs.length-1,index+(event.deltaY>0?1:-1)));
      this.switchTab(tabs[next].dataset.tab);
    },{passive:false});
    document.addEventListener('pointerdown',event=>{
      if(this.busy||!event.target.closest('.workspace')||event.target.closest('#canvas-stage,[data-canvas-handle]'))return;
      const viewport=this.editor.viewport,rect=viewport.getBoundingClientRect();
      if(event.target===viewport&&(event.clientX>=rect.left+viewport.clientLeft+viewport.clientWidth||event.clientY>=rect.top+viewport.clientTop+viewport.clientHeight))return;
      if(this.prefs.selectionMode==='paint'&&this.doc.selectedObjects.length)this.finishSelection();
      else {this.closeObjectSession();this.doc.selected=[];this.changedUI();}
    });
    document.addEventListener("keydown", (e) => this.keyDown(e));
    document.addEventListener('keyup',event=>{if(event.key==='Shift'){this.shiftShortcutsActive=false;this.updateShortcutTable();}});
    window.addEventListener('blur',()=>{this.shiftShortcutsActive=false;this.updateShortcutTable();});
    for(const [id,key] of [['wand-tolerance','wandTolerance'],['wand-contiguous','wandContiguous'],['wand-merged','wandMerged']]){
      const field=document.getElementById(id);
      if(field.type==='checkbox')field.checked=this.prefs[key];else field.value=this.prefs[key];
      const update=()=>{
        const value=field.type==='checkbox'?field.checked:Math.max(0,Math.min(255,Math.round(Number(field.value)||0)));
        if(this.prefs[key]===value)return;
        this.prefs[key]=value;
        if(key==='wandTolerance')this.editor.retuneWand();
        this.savePrefs();
      };
      if(field.type==='number')field.oninput=()=>{if(field.value!=='')update();};
      field.onchange=()=>{update();if(field.type==='number')field.value=this.prefs[key];};
    }
    this.editor.viewport.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      this.editor.viewport.classList.add("drop-zone");
    });
    this.editor.viewport.addEventListener("dragleave", () =>
      this.editor.viewport.classList.remove("drop-zone"),
    );
    this.editor.viewport.addEventListener("drop", async (e) => {
      e.preventDefault();
      this.editor.viewport.classList.remove("drop-zone");
      try {
        const ids = e.dataTransfer.getData("application/paintplus-assets");
        if (ids) {
          for (const id of JSON.parse(ids)) await this.library.insert(id);
        } else
          for (const file of e.dataTransfer.files) {
            if (file.name.toLowerCase().endsWith(".paintplus"))
              await this.openBrowserFile(file);
            else if (file.type.startsWith("image/")) {
              const source = await imageCanvas(await this.fileURL(file));
              this.finishSelection();
              this.doc.insert(source, file.name, this.prefs.assetOwnLayer, this.insertionOptions());
              if(this.prefs.dropFolder&&window.desktop){
                const folder=await desktop.useDroppedFolder(file);
                if(folder)this.setSessionFolder(folder);
              }
              if(this.prefs.dropName)document.querySelector("#filename").value = this.fileName = file.name.replace(/\.[^.]+$/, "");
              this.setTool("move",{preserveSelection:true});
              this.changedUI();
            }
          }
      } catch (err) {
        this.toast(err.message);
      }
    });
    document.querySelector('#hand-wobble').addEventListener('change',event=>{this.prefs.handWobble=event.target.checked;this.updateShapeStyle({handWobble:event.target.checked});this.savePrefs();});
    const list = document.querySelector("#layer-list");
    document.querySelector('#layer-color2-transparency').addEventListener('change',event=>{const mode=event.target.checked?'color2':'alpha';this.textEditor.finish();this.letteringEditor?.finish();this.doc.action('Layer transparency mode',()=>{this.doc.layerTransparency=mode;});this.prefs.layerTransparencyMode=mode;this.savePrefs();});
    document.querySelector('#layer-own-assets').addEventListener('change',event=>{this.prefs.assetOwnLayer=event.target.checked;this.savePrefs();});
    list.addEventListener("click", (e) => {
      if(e.target.closest('.layer-name-input'))return;
      const header=e.target.closest('[data-layer-group]');
      if(header){this.layerFocused=false;this.editor.groupRegionArmed=false;this.finishSelection();this.doc.focusLayers(this.doc.layers.filter(layer=>layer.group===header.dataset.layerGroup).map(layer=>layer.id));this.updateLayers();return;}
      const row = e.target.closest(".layer-row");
      if (!row) return;
      const layer = this.doc.layers.find((l) => l.id === row.dataset.id);
      this.layerFocused = true;if(!e.target.closest('button'))row.focus();
      if(this.prefs.selectionMode==='paint'&&this.doc.selectedObjects.length&&e.target.closest('.lock-layer'))this.finishSelection();
      if (e.target.closest(".delete-layer-row")) { try { this.deleteLayer(layer); } catch (error) { this.toast(error.message); } }
      else if (e.target.closest(".visibility"))
        this.doc.setLayerVisibility(layer.id,!layer.visible);
      else if (e.target.closest(".lock-layer"))
        this.doc.action("Toggle layer lock", () => {
          const current=this.doc.layers.find(item=>item.id===layer.id);current.locked = !current.locked;
          if (current.locked)
            this.doc.selected = this.doc.selected.filter(
              (id) => !layer.objects.some((o) => o.id === id),
            );
        });
      else {
        const focusedLayers=[...this.doc.selectedLayers];this.editor.groupRegionArmed=false;this.finishSelection();
        let ids=[layer.id];
        if(e.shiftKey&&this.layerAnchor){const a=this.doc.layers.findIndex(item=>item.id===this.layerAnchor),b=this.doc.layers.findIndex(item=>item.id===layer.id);ids=this.doc.layers.slice(Math.min(a,b),Math.max(a,b)+1).map(item=>item.id);}
        else if(e.ctrlKey)ids=focusedLayers.includes(layer.id)?focusedLayers.filter(id=>id!==layer.id):[...focusedLayers,layer.id];
        else this.layerAnchor=layer.id;
        this.doc.focusLayers(ids);this.doc.activeLayerId=layer.id;
        this.changedUI();
      }
      this.updateLayers();
    });
    list.addEventListener('dblclick',event=>{
      const group = event.target.closest('[data-layer-group]')?.dataset.layerGroup;
      if(group) {
        const members=this.doc.layers.filter(layer=>layer.group===group);
        const header=event.target.closest('[data-layer-group]');
        if(header.querySelector('input'))return;
        event.preventDefault();
        const label=header.querySelector('span'),field=document.createElement('input');
        field.className='layer-name-input';field.id='group-name';field.maxLength=200;
        field.setAttribute('aria-label','Group name');field.value=members[0].groupName||'Group';
        label.hidden=true;header.append(field);
        field.onkeydown=e=>{
          e.stopPropagation();
          if(e.key==='Escape')field.value='';
          if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();field.blur();}
        };
        field.onblur=()=>{
          const name=field.value.trim();
          label.hidden=false;field.remove();
          if(name&&name!==members[0].groupName)this.doc.action("Rename group",()=>members.forEach(layer=>layer.groupName=name));
        };
        field.focus();field.select();
        return;
      }
      const name=event.target.closest('.layer-name');if(name&&!event.target.closest('input')){event.preventDefault();this.renameLayer(name.closest('.layer-row').dataset.id);}});
    list.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const row = e.target.closest(".layer-row");
      if (!row) return;
      if(this.doc.activeLayerId !== row.dataset.id) {
        this.finishSelection();
        this.doc.focusLayers([row.dataset.id]);
      }
      this.updateLayers();
      this.menuAt(e.clientX, e.clientY, [
        {
          label: "Rename layer…",
          icon: "pencil",
          run: () => this.renameLayer(row.dataset.id),
        },
        {
          label: "Duplicate layer",
          icon: "duplicate",
          run: () => this.action("duplicate-layer"),
        },
        {
          label: "Merge down",
          icon: "merge",
          run: () => this.action("merge-layer"),
        },
        {
          label: "Group selected layers / objects",
          icon: "group",
          run: () => this.action("group"),
        },
        {
          label: "Ungroup selected layers / objects",
          icon: "group",
          run: () => this.action("ungroup"),
        },
        {
          label: "Delete layer",
          icon: "trash",
          run: () => this.action("delete-layer"),
        },
      ]);
    });
    list.addEventListener("dragstart", (e) => {
      const row = e.target.closest(".layer-row");
      if (row) {
        e.dataTransfer.setData("application/paintplus-layer", row.dataset.id);
        e.dataTransfer.effectAllowed = "move";
      }
    });
    list.addEventListener("dragover", (e) => {
      e.preventDefault();
    });
    list.addEventListener("drop", (e) => {
      e.preventDefault();
      const from = e.dataTransfer.getData("application/paintplus-layer"),
        row = e.target.closest(".layer-row");
      if (!from || !row || from === row.dataset.id) return;
      const i = this.doc.layers.findIndex((l) => l.id === from),
        j = this.doc.layers.findIndex((l) => l.id === row.dataset.id);
      if (i < 0 || j < 0) return;
      this.doc.action("Reorder layers", () => {
        this.doc.layers.splice(j, 0, ...this.doc.layers.splice(i, 1));
      });
    });
    this.bindLayersWidth();
    for (const [id, property, axis, minimum, maximum] of [['assets-width-splitter', 'assetsWidth', 'clientX', 180, 600], ['asset-splitter', 'categoriesHeight', 'clientY', 65, 650]]) {
      const splitter = document.getElementById(id);
      splitter.addEventListener('pointerdown', event => {
        event.preventDefault();const start = event[axis], size = this.prefs[property];splitter.setPointerCapture(event.pointerId);
        splitter.onpointermove = moving => { this.prefs[property] = Math.max(minimum, Math.min(maximum, size + moving[axis] - start));this.applyPrefs(); };
        splitter.onpointerup = () => { splitter.onpointermove = null;this.savePrefs(); };
      });
      splitter.addEventListener('keydown', event => {
        if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
        event.preventDefault();this.prefs[property] = Math.max(minimum, Math.min(maximum, this.prefs[property] + (['ArrowLeft','ArrowUp'].includes(event.key) ? -10 : 10)));this.applyPrefs();this.savePrefs();
      });
    }
    document.addEventListener('pointerdown', event => { if (!event.target.closest('#layer-list,.layer-actions')) this.layerFocused = false; });
    if (this.settings.outputFolder)
      document.querySelector("#output-folder").textContent =
        this.settings.outputFolder;
  }
  updateLayers() {
    const list = document.querySelector("#layer-list");
    if (!list) return;
    const rows=new Map([...list.querySelectorAll('.layer-row')].map(row=>[row.dataset.id,row]));
    document.querySelector('#layer-group-hint').classList.toggle('hidden',!this.doc.editGroupId);
    const headers=new Map([...list.querySelectorAll('.layer-group-header')].map(header=>[header.dataset.layerGroup,header])),ordered=[],groups=new Set();
    [...this.doc.layers].reverse().forEach((layer,index)=>{
      let row=rows.get(layer.id);
      if(!row) {
        row=document.createElement('div');row.dataset.id=layer.id;row.draggable=true;row.tabIndex=0;
        row.innerHTML=`<button class="visibility" draggable="false">${icon("eye",16)}</button><img><span class="layer-name"></span><button class="lock-layer" draggable="false">${icon("lock",15)}</button><button class="delete-layer-row" draggable="false">${icon("trash",15)}</button>`;
      }
      if(layer.group&&!groups.has(layer.group)){
        groups.add(layer.group);let header=headers.get(layer.group);if(!header){header=document.createElement('button');header.className='layer-group-header';header.dataset.layerGroup=layer.group;header.innerHTML=icon('group',15)+'<span></span>';header.title='Double-click to rename · choose Select to edit an area across the group';}const name=layer.groupName||'Group';if(header.querySelector('span').textContent!==name)header.querySelector('span').textContent=name;header.setAttribute('aria-label','Select '+name);header.setAttribute('aria-pressed',String(this.doc.editGroupId===layer.group));ordered.push(header);headers.delete(layer.group);
      }
      row.className=`layer-row ${layer.id===this.doc.activeLayerId?'active':''} ${this.doc.selectedLayers.includes(layer.id)?'multi-selected':''} ${layer.group?'grouped-layer':''} ${layer.locked?'locked':''} ${!layer.visible?'hidden-layer':''}`;
      row.setAttribute('aria-selected',String(this.doc.selectedLayers.includes(layer.id)));
      const visibility=row.querySelector('.visibility'),lock=row.querySelector('.lock-layer'),remove=row.querySelector('.delete-layer-row');
      visibility.title=(layer.visible?'Hide':'Show')+' layer';visibility.setAttribute('aria-label',(layer.visible?'Hide ':'Show ')+layer.name);visibility.setAttribute('aria-pressed',String(layer.visible));
      lock.title=(layer.locked?'Unlock':'Lock')+' layer';lock.setAttribute('aria-label',(layer.locked?'Unlock ':'Lock ')+layer.name);
      remove.title='Delete layer';remove.setAttribute('aria-label','Delete '+layer.name);
      row.querySelector('.layer-name').title=layer.name;
      row.querySelector('img').alt=layer.name+' thumbnail';if(!row.querySelector('.layer-name-input'))row.querySelector('.layer-name').innerHTML=this.escape(layer.name)+(layer.objects.some(object=>object.group)?'<span class="group-badge">▧</span>':'');
      ordered.push(row);
      rows.delete(layer.id);
    });
    for(const row of rows.values())row.remove();for(const header of headers.values())header.remove();
    ordered.forEach((node,index)=>{if(list.children[index]!==node)list.insertBefore(node,list.children[index]||null);});
    for (const l of this.doc.layers) {
      const thumb = canvas(42, 42),
        ctx = thumb.getContext("2d"),
        b = l.objects.length
          ? selectionBounds(l.objects)
          : { x: 0, y: 0, width: this.doc.width, height: this.doc.height },
        scale = Math.min(40 / b.width, 40 / b.height);
      ctx.translate(
        (42 - b.width * scale) / 2 - b.x * scale,
        (42 - b.height * scale) / 2 - b.y * scale,
      );
      ctx.scale(scale, scale);
      drawLayer(ctx,l,this.doc.layerKey(l),this.doc.renderRevision);
      list.querySelector(`[data-id="${l.id}"] img`).src = thumb.toDataURL();
    }
  }
  renameLayer(layerId){
    const layer=this.doc.layers.find(layer=>layer.id===layerId),row=document.querySelector(`#layer-list [data-id="${layerId}"]`);if(!layer||!row)return;
    const name=row.querySelector('.layer-name'),field=document.createElement('input');field.className='layer-name-input';field.value=layer.name;field.setAttribute('aria-label','Layer name');field.maxLength=200;name.replaceChildren(field);row.draggable=false;
    let done=false;const finish=save=>{if(done)return;done=true;const value=field.value.trim();field.remove();row.draggable=true;if(save&&value&&value!==layer.name)this.doc.action('Rename layer',()=>{const current=this.doc.layers.find(layer=>layer.id===layerId);if(current)current.name=value;});this.updateLayers();};
    field.addEventListener('pointerdown',event=>event.stopPropagation());field.addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='Enter'||event.key==='Escape'){event.preventDefault();finish(event.key==='Enter');}});field.addEventListener('blur',()=>finish(true));field.focus();field.select();
  }
  selectionMenu(x,y) {
    const editable=this.selectedEditable();
    this.menuAt(x,y,[
      {label:'Cut',icon:'cut',disabled:!editable,run:async()=>{this.textEditor.finish();this.letteringEditor?.finish();await this.action('cut');}},
      {label:'Copy',icon:'duplicate',run:async()=>{this.textEditor.finish();this.letteringEditor?.finish();await this.action('copy');}},
      {label:'Delete',icon:'trash',disabled:!editable,run:()=>{this.textEditor.finish();this.letteringEditor?.finish();return this.action('delete');}},
      null,
      {label:'Cut into new layer',icon:'duplicate',disabled:!editable,run:()=>{this.textEditor.finish();this.letteringEditor?.finish();this.closeObjectSession();this.doc.cutIntoLayer(this.color2);this.tool=this.selectionOrigin||'select';this.switchTab('home');this.changedUI();}}
    ]);
  }
  menu(anchor, items) {
    const r = anchor?.getBoundingClientRect() || { left: 70, bottom: 62 };
    this.menuAt(r.left, r.bottom, items);
  }
  menuAt(x, y, items) {
    const el = document.querySelector("#menu");
    el.replaceChildren();
    for (const item of items) {
      if (item === null) {
        el.append(document.createElement("hr"));
        continue;
      }
      const b = document.createElement("button");
      b.innerHTML =
        (item.icon ? icon(item.icon, 17) : "") +
        `<span>${this.escape(item.label)}</span>`;
      b.disabled = !!item.disabled;
      b.onclick = async (e) => {
        e.stopPropagation();
        this.closeMenu();
        try {
          await item.run();
        } catch (err) {
          this.toast(err.message);
        }
      };
      el.append(b);
    }
    el.classList.remove("hidden");
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(0, Math.min(x, innerWidth - r.width - 8)) + "px";
    el.style.top = Math.max(0, Math.min(y, innerHeight - r.height - 8)) + "px";
  }
  closeMenu() {
    document.querySelector("#menu").classList.add("hidden");
  }
  dialog(title, content, actions = [], options = {}) {
    this.closeDialog();
    const root = document.querySelector("#modal-root");
    root.classList.toggle("floating-dialog", !!options.floating);
    root.classList.toggle('nonmodal', !!options.nonmodal);
    root.innerHTML = `<div class="modal-shade"><section class="dialog" role="dialog" aria-label="${this.escape(title)}"><header><span>${this.escape(title)}</span><button class="dialog-close" title="Close" aria-label="Close dialog">${icon("close", 17)}</button></header><div class="dialog-body">${content}</div>${actions.length ? '<div class="dialog-actions"></div>' : ""}</section></div>`;
    const close = () => {
      options.onCancel?.();
      this.closeDialog();
    };
    root.querySelector(".dialog-close").onclick = close;
    for (const action of actions) {
      const b = document.createElement("button");
      b.textContent = action.label;
      if (action.primary) b.className = "primary";
      b.onclick = async () => {
        try {
          await action.run();
        } catch (e) {
          this.toast(e.message);
        }
      };
      root.querySelector(".dialog-actions").append(b);
    }
    const el = root.querySelector(".dialog"),
      head = el.querySelector("header");
    head.onpointerdown = (e) => {
      if (e.target.closest("button")) return;
      const r = el.getBoundingClientRect(),
        start = { x: e.clientX, y: e.clientY };
      el.style.position = "fixed";
      el.style.left = r.left + "px";
      el.style.top = r.top + "px";
      el.style.right = "auto";
      el.style.margin = "0";
      head.setPointerCapture(e.pointerId);
      head.onpointermove = (ev) => {
        el.style.left =
          Math.min(
            innerWidth - 100,
            Math.max(0, r.left + ev.clientX - start.x),
          ) + "px";
        el.style.top =
          Math.min(
            innerHeight - 50,
            Math.max(0, r.top + ev.clientY - start.y),
          ) + "px";
      };
      head.onpointerup = () => {
        head.onpointermove = null;
      };
    };
    this.modalCleanup = options.cleanup || null;
    this.modalCancel = close;
    setTimeout(() => {
      // Initial focus must not override a field or slider the user already chose,
      // nor reach into a different dialog opened before this timer completes.
      if (el.isConnected && !el.contains(document.activeElement))
        el.querySelector("input:not([type=checkbox]),textarea,select")?.focus();
    }, 30);
    return el;
  }
  closeDialog() {
    if (this.modalCleanup) {
      const cleanup = this.modalCleanup;
      this.modalCleanup = null;
      cleanup();
    }
    const root = document.querySelector("#modal-root");
    if (root) {
      root.replaceChildren();
      root.classList.remove("floating-dialog");
      root.classList.remove('nonmodal');
    }
    this.modalCancel = null;
  }
  async confirm(title, text) {
    return new Promise((resolve) => {
      this.dialog(
        title,
        `<p>${this.escape(text)}</p>`,
        [
          {
            label: "Cancel",
            run: () => {
              this.closeDialog();
              resolve(false);
            },
          },
          {
            label: "Continue",
            primary: true,
            run: () => {
              this.closeDialog();
              resolve(true);
            },
          },
        ],
        { onCancel: () => resolve(false) },
      );
    });
  }
  async prompt(title, label, value = "") {
    return new Promise((resolve) => {
      this.dialog(
        title,
        `<label>${this.escape(label)}</label><input id="prompt-input" value="${this.escape(value)}" maxlength="120">`,
        [
          {
            label: "Cancel",
            run: () => {
              this.closeDialog();
              resolve(null);
            },
          },
          {
            label: "OK",
            primary: true,
            run: () => {
              const v = document.querySelector("#prompt-input").value.trim();
              this.closeDialog();
              resolve(v);
            },
          },
        ],
        { onCancel: () => resolve(null) },
      );
      document.querySelector("#prompt-input").onkeydown = (e) => {
        if (e.key === "Enter") {
          const v = e.target.value.trim();
          this.closeDialog();
          resolve(v);
        }
      };
    });
  }
  async runBusy(message, fn) {
    if (this.busy) throw new Error("Please wait for the current operation.");
    this.busy = true;
    document.body.classList.add("busy");
    this.toast(message, 600000);
    try {
      return await fn();
    } finally {
      this.busy = false;
      document.body.classList.remove("busy");
      document.querySelector("#toast").classList.remove("show");
      this.changedUI();
    }
  }
  async action(action, anchor) {
    if (this.busy && !["minimize", "maximize", "close"].includes(action)) {
      this.toast("Please wait for the current operation.");
      return;
    }
    this.closeMenu();
    if (this.editor.pendingShape) {
      if (action === "undo") {
        this.editor.pendingShape = null;
        this.editor.requestRender();
        return;
      }
      this.editor.finishPending();
    }
    const doc = this.doc;
    const layer = doc.activeLayer;
    if (action.startsWith("tool:")) return this.setTool(action.slice(5));
    switch (action) {
      case "minimize":
      case "maximize":
      case "close":
        if (window.desktop) await window.desktop.windowAction(action);
        else if (action === "maximize")
          document.body.classList.toggle("fullscreen");
        else if (action === "close")
          this.toast(
            "Use your browser window to close this development preview.",
          );
        break;
      case "file":
        this.menu(anchor, [
          {
            label: "New · Ctrl+N",
            icon: "plus",
            run: () => this.newDocument(),
          },
          { label: "Open… · Ctrl+O", icon: "folder", run: () => this.open() },
          { label: "Save · Ctrl+S", icon: "save", run: () => this.save() },
          {
            label: "Save As… · Ctrl+Shift+S",
            icon: "save",
            run: () => this.save(true),
          },
          {
            label: "Save editable project…",
            icon: "duplicate",
            run: () => this.save(true, "paintplus"),
          },
          null,
          {
            label: "Open example scene",
            icon: "image",
            run: () => this.demo(),
          },
          {
            label: "Image properties…",
            icon: "resize",
            run: () => this.canvasDialog(),
          },
          null,
          { label: "Help", icon: "gear", run: () => this.help() },
        ]);
        break;
      case "new":
        await this.newDocument();
        break;
      case "open":
        await this.open();
        break;
      case "save":
        await this.save();
        break;
      case "save-as":
        await this.save(true);
        break;
      case "replace": return this.quickSave(true);
      case "quick-save":
        await this.quickSave();
        break;
      case "choose-output":
        await this.chooseOutput();
        break;
      case "undo":
        this.textEditor.finish();this.letteringEditor?.finish();
        if (document.querySelector("#modal-root.floating-dialog")) this.modalCancel?.();
        this.editor.selectionRect = null;
        this.closeObjectSession();
        doc.history.undo();
        this.restoreStrokeWidths();
        this.changedUI();
        break;
      case "redo":
        this.textEditor.finish();this.letteringEditor?.finish();
        if (document.querySelector("#modal-root.floating-dialog")) this.modalCancel?.();
        this.closeObjectSession();
        doc.history.redo();
        this.restoreStrokeWidths();
        { const command=doc.history.undoStack.at(-1);if(command?.sessionKey===this.sessionKey() && doc.selectedObjects.some(object=>object.draft))command.sessionOpen=true; }
        this.changedUI();
        break;
      case "paste":
        await this.paste();
        break;
      case "copy":
        if (!doc.selectedObjects.length) {
          this.toast("Select pixels or objects to copy.");
          break;
        }
        await this.copy();
        break;
      case "cut":
        if (!doc.selectedObjects.length) {
          this.toast("Select pixels or objects to cut.");
          break;
        }
        if (await this.copy()) doc.deleteSelected(this.color2);
        break;
      case "crop":
        {
          const b =
            this.editor.selectionRect || axisBounds(doc.selectedObjects);
          if (b) {
            doc.crop(b);
            this.editor.selectionRect = null;
          } else {
            await this.setTool("select");
            this.toast("Select a rectangle, then click Crop.");
          }
        }
        break;
      case "resize":
        this.resizeDialog();
        break;
      case "finish-lettering":this.letteringEditor.finish();break;
      case "finish-text":
        this.textEditor.finish();this.letteringEditor?.finish();break;
      case "apply-canvas-size":
        doc.resizeCanvas(Number(document.querySelector('#canvas-width').value), Number(document.querySelector('#canvas-height').value), this.color2);break;
      case "canvas-size":
        this.canvasDialog();
        break;
      case "rotate-menu":
        this.menu(anchor, [
          {
            label: "Resize & Rotate…",
            icon: "resize",
            run: () => this.resizeDialog(),
          },
          {
            label: "Rotate left 90°",
            icon: "rotate",
            run: () => this.rotate(-90),
          },
          {
            label: "Rotate right 90°",
            icon: "rotateRight",
            run: () => this.rotate(90),
          },
          { label: "Rotate 180°", icon: "rotate", run: () => this.rotate(180) },
          {
            label: "Flip horizontal",
            icon: "flipH",
            run: () => this.flip("H"),
          },
          { label: "Flip vertical", icon: "flipV", run: () => this.flip("V") },
        ]);
        break;
      case "brush-menu":
        this.menu(
          anchor,
          [
            "round",
            "square",
            "calligraphy",
            "airbrush",
            "oil",
            "crayon",
            "marker",
            "watercolor",
          ].map((brush) => ({
            label: brush[0].toUpperCase() + brush.slice(1) + " brush",
            icon: "brush",
            run: () => {
              this.brush = brush;
              this.setTool("brush");
            },
          })),
        );
        break;
      case "size-menu":
        this.sizeMenu(anchor);
        break;
      case "color1":
        this.activeColor = 1;
        this.updateColors();
        break;
      case "color2":
        this.activeColor = 2;
        this.updateColors();
        break;
      case "custom-color":
        this.colorDialog();
        break;
      case "flip-h": case "flip-v": case "rotate-left": case "rotate-right":
        return this.runShortcut(action);
      case "thinner": case "thicker":
        return this.setStrokeWidth(this.width+(action==="thicker"?1:-1));
      case "toggle-group": {
        const ids=doc.selectedLayers.length?doc.selectedLayers:[layer.id];
        const members=doc.layers.filter(l=>ids.includes(l.id));
        if(members[0]?.group && members.every(l=>l.group===members[0].group))doc.ungroupLayers(ids);
        else if(ids.length>1)doc.groupLayers(ids);
        else this.toast("Ctrl-click layers to group them. Double-click a group heading to rename it.");
        break;
      }
      case "shape-shortcuts": return this.shapeShortcutDialog();
      case "new-layer":
        this.finishSelection();
        doc.addLayer();
        doc.selected = [];
        break;
      case "layer-up":
      case "layer-down":
        {
          const i = doc.layers.indexOf(layer),
            j = i + (action === "layer-up" ? 1 : -1);
          if (j >= 0 && j < doc.layers.length)
            doc.action("Reorder layer", () => {
              [doc.layers[i], doc.layers[j]] = [doc.layers[j], doc.layers[i]];
            });
        }
        break;
      case "duplicate-layer":
        doc.assertAllocation(doc.width * doc.height * 4);
        doc.action(
          "Duplicate layer",
          () => {
            const c = {
              ...layer,
              id: id(),
              name: layer.name + " copy",
              canvas: cloneCanvas(layer.canvas),
              objects: layer.objects.map((o) => ({ ...o, id: id() })),
            };
            doc.layers.splice(doc.layers.indexOf(layer) + 1, 0, c);
            doc.activeLayerId = c.id;
            doc.selected = c.objects.map((o) => o.id);
          },
          doc.width * doc.height * 4,
        );
        break;
      case "delete-layer":
        this.deleteLayer(layer);break;
      case "merge-layer":
        doc.mergeDown();
        break;
      case "lock-background":
        doc.action(
          "Lock Background",
          () => (doc.layers[0].locked = !doc.layers[0].locked),
        );
        break;
      case "group":
        doc.groupSelected();
        break;
      case "ungroup":
        doc.ungroupSelected();
        break;
      case "rasterize": {
        this.textEditor.finish();this.letteringEditor?.finish();const previous=doc.history.undoStack.at(-1);
        if(doc.selectedObjects.length && doc.selectedObjects.every(object=>object.type==='selection'||object.aiCutout||object.draft))this.finishSelection();
        else { await this.runBusy('Rendering from original pixels…',()=>doc.rasterize(resample));this.coalesceCommit(previous);this.closeObjectSession(); }
        this.tool=this.selectionOrigin||'select';break;
      }
      case "duplicate":
        doc.duplicateSelected();
        break;
      case "delete":
        doc.deleteSelected(this.color2);
        break;
      case "toggle-assets":
        this.prefs.assetsOpen = !this.prefs.assetsOpen;
        this.applyPrefs();
        this.savePrefs();
        break;
      case "toggle-layers":
        this.prefs.layersOpen = !this.prefs.layersOpen;
        this.applyPrefs();
        this.savePrefs();
        break;
      case "toggle-ribbon":
        document.querySelector("#app").classList.toggle("ribbon-collapsed");
        break;
      case "asset-grid":
        this.prefs.assetList = false;
        this.library.render();
        this.savePrefs();
        break;
      case "asset-list":
        this.prefs.assetList = true;
        this.library.render();
        this.savePrefs();
        break;
      case "add-folder":
        await this.library.addFolder();
        break;
      case "add-assets":
        if (window.desktop)
          await this.library.addFiles(await window.desktop.chooseAssets());
        else document.querySelector("#asset-input").click();
        break;
      case "asset-settings":
        this.menu(anchor, [
          {
            label: "New category…",
            icon: "plus",
            run: () => this.library.createCategory(),
          },
          {
            label: "Import image files…",
            icon: "image",
            run: () => this.action("add-assets"),
          },
          {
            label: "Add existing folder…",
            icon: "folder",
            run: () => this.library.addFolder(),
          },
          {
            label: "Insert selected assets",
            icon: "plus",
            run: () => this.library.insertSelected(),
          },
          {
            label: "Remove selected from library",
            icon: "trash",
            run: () => this.library.removeSelected(),
          },
        ]);
        break;
      case "deselect":this.finishSelection();break;
      case "wand-invert":this.editor.invertWand();break;
      case "shortcuts":
        this.shortcutsDialog();
        break;
      case "settings":
        this.settingsDialog();
        break;
      case "help":
        this.help();
        break;
      case "zoom-in":
        this.editor.setZoom(stepZoom(this.zoom, 1));
        break;
      case "zoom-out":
        this.editor.setZoom(stepZoom(this.zoom, -1));
        break;
      case "zoom-reset":
        this.editor.setZoom(1);
        break;
      case "zoom-fit":
        this.editor.fit();
        break;
      case "fullscreen":
        document.body.classList.toggle("fullscreen");
        break;
      case "background-remove":
        await this.removeBackground();
        break;
    }
    this.changedUI();
  }
  keyDown(e) {
    if(e.key==='Shift'){this.shiftShortcutsActive=true;this.updateShortcutTable();}
    const target = e.target;
    if ((e.ctrlKey || e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
      e.preventDefault();this.action(e.key.toLowerCase() === 'y' || e.shiftKey ? 'redo' : 'undo').catch(error => this.toast(error.message));return;
    }
    if (target.closest("input,textarea,select,[contenteditable=true]")) {
      if (e.key === "Escape") this.modalCancel?.();
      return;
    }
    if (e.key === "Escape") {
      this.editor.pendingShape = null;
      if (this.modalCancel) {
        this.modalCancel();
        return;
      }
      this.closeMenu();
      this.doc.selected = [];
      this.editor.selectionRect = null;
      this.changedUI();
      return;
    }
    if (document.querySelector("#modal-root:not(.floating-dialog) .dialog")) return;
    if (this.busy) return;
    if (e.key === "Enter" && this.editor.pendingShape) {
      e.preventDefault();
      this.editor.finishPending();
      return;
    }
    if (e.ctrlKey && (e.code === "NumpadAdd" || e.code === "NumpadSubtract")) {
      e.preventDefault();
      this.setStrokeWidth(this.width + (e.code === "NumpadAdd" ? 1 : -1));
      return;
    }
    const ctrl = e.ctrlKey || e.metaKey,
      key = e.key.toLowerCase();
    let action;
    if (ctrl) {
      action = {
        n: "new",
        o: "open",
        s: e.shiftKey ? "save-as" : "save",
        z: e.shiftKey ? "redo" : "undo",
        y: "redo",
        c: "copy",
        x: "cut",
        v: "paste",
        d: e.shiftKey ? "duplicate" : "deselect",
        g: e.shiftKey ? "ungroup" : "group",

      }[key];
      if (key === "a") {
        e.preventDefault();
        this.selectAll();
        return;
      }
    } else if (e.altKey) {
      const asset = this.library.assets.find((a) => a.shortcut === key);
      if (asset) {
        e.preventDefault();
        this.library.insert(asset.id);
        return;
      }
    } else if (numberKey(e)!==null) {
      e.preventDefault();
      Promise.resolve(this.runShortcut((e.shiftKey?this.prefs.shiftShortcuts:this.prefs.shortcuts)[numberKey(e)])).catch(error=>this.toast(error.message));
      return;
    } else if (e.key === "Delete") { if(!this.layerFocused&&this.doc.selectedObjects.some(object=>object.type==='text'))return;action = this.layerFocused || target.closest(".layer-row") ? "delete-layer" : "delete"; }
    else if (e.key === "Enter" && this.doc.selected.length)
      action = "rasterize";
    else if (
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key) &&
      this.doc.selected.length
    ) {
      e.preventDefault();
      if (!this.selectedEditable()) return;
      const step = 1,
        dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0,
        dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      const before = this.doc.metadata();
      {
        if (e.shiftKey) for (const layer of this.doc.layers) {
          const objects = layer.objects.filter(o => this.doc.selected.includes(o.id));
          if (!objects.length) continue;
          this.doc.assertAllocation(this.doc.width * this.doc.height * 4);
          layer.canvas = cloneCanvas(layer.canvas);
          for (const object of objects) drawObject(layer.canvas.getContext('2d'), object);
        }
        for (const o of this.doc.selectedObjects) {
          o.x += dx;
          o.y += dy;
        }
      }
      this.recordTransform(before,e.shiftKey ? "Smear selection" : "Nudge objects");
      return;
    }
    if (action) {
      e.preventDefault();
      this.action(action).catch((err) => this.toast(err.message));
    }
  }
  sizeMenu(anchor) {
    this.menu(
      anchor,
      [1, 2, 3, 4, 5, 8, 10, 16, 24, 32]
        .map((width) => ({
          label: width + " px",
          run: () => {
            this.setStrokeWidth(width);
          },
        }))
        .concat([
          {
            label: "Exact width…",
            icon: "gear",
            run: async () => {
              const v = await this.prompt(
                "Line width",
                "Width in pixels (1–256)",
                String(this.width),
              );
              if (v !== null) {
                if (
                  !Number.isInteger(Number(v)) ||
                  Number(v) < 1 ||
                  Number(v) > 256
                )
                  throw new Error("Enter a whole number from 1 to 256.");
                this.setStrokeWidth(Number(v));
              }
            },
          },
        ]),
    );
    const el = document.querySelector("#menu");
    el.querySelectorAll("button").forEach((b, i) => {
      if (i < 10) {
        b.classList.add("size-option");
        const line = document.createElement("i");
        line.style.height =
          Math.min(10, [1, 2, 3, 4, 5, 8, 10, 16, 24, 32][i]) + "px";
        b.append(line);
      }
    });
  }
  rememberColor(value, slot=null) {
    if(!/^#[0-9a-f]{6}$/i.test(value))return;value=value.toLowerCase();
    const colors=Array.from({length:10},(_,index)=>this.prefs.paletteColors?.[index]||null);
    let index=Number.isInteger(slot)&&slot>=0&&slot<colors.length?slot:colors.indexOf(value);
    if(index<0)index=colors.indexOf(null);
    if(index<0){index=this.prefs.paletteNext||0;this.prefs.paletteNext=(index+1)%colors.length;}
    colors[index]=value;this.prefs.paletteColors=colors;this.updateColors();this.savePrefs();
  }
  colorDialog(initial = this.activeColor === 1 ? this.color1 : this.color2, apply = null) {
    const slot=this.activeColor;
    return editColors(this,initial,apply || (value=>{this.choosePaintColor(value,slot);}),apply?null:this.paletteTarget??null);
  }
  settingsDialog() {
    const previousTransparency = this.prefs.transparentSelection;
    this.dialog(
      "PaintPlus settings",
      `<div class="check-row">${[['rulers','Rulers'],['statusBar','Status bar'],['grid','Gridlines']].map(([key,label])=>`<label><input id="pref-${key}" type="checkbox" ${this.prefs[key]?'checked':''}> ${label}</label>`).join(' ')}</div><label class="check-row"><input id="pref-export-alpha" type="checkbox" ${this.prefs.keepExportTransparency?"checked":""}> Keep transparency in saved PNG/WebP images (uncheck to fill with white)</label><label class="check-row"><input id="pref-own-layer" type="checkbox" ${this.prefs.assetOwnLayer ? "checked" : ""}> Insert assets on their own layer</label><label class="check-row"><input id="pref-aspect" type="checkbox" ${this.prefs.aspectLock ? "checked" : ""}> Maintain aspect ratio while resizing objects</label><label class="check-row"><input id="pref-transparent" type="checkbox" ${this.prefs.transparentSelection ? "checked" : ""}> Transparent selection (Color 2)</label><label class="check-row"><input id="pref-smooth" type="checkbox" ${this.prefs.smoothPreview ? "checked" : ""}> Smooth preview while resizing</label><div class="prefs-row"><label>Selection behavior</label><select id="pref-selection-mode"><option value="paint" ${this.prefs.selectionMode === "paint" ? "selected" : ""}>Paint: click outside to commit</option><option value="persistent" ${this.prefs.selectionMode === "persistent" ? "selected" : ""}>Keep floating selections editable</option></select></div><fieldset class="drop-settings"><legend>Quick Save for dropped images</legend><label><input id="pref-dropName" type="checkbox" ${this.prefs.dropName?'checked':''}> Use the file name</label><label><input id="pref-dropFolder" type="checkbox" ${this.prefs.dropFolder?'checked':''}> Use its folder for this session</label></fieldset><label class="check-row"><input id="pref-grow-paste" type="checkbox" ${this.prefs.growCanvasOnPaste ? "checked" : ""}> Expand the canvas to fit larger pasted images</label><div class="prefs-row"><label>Fill tolerance (0 = exact)</label><input id="pref-tolerance" type="number" min="0" max="100" value="${this.prefs.fillTolerance}"></div><p>True PNG alpha is always preserved. Color-2 transparency removes only exact matches and applies to floating pixel selections. Right-click a palette color to set Color 2.</p>`,
      [
        { label: "Cancel", run: () => this.closeDialog() },
        {
          label: "Save settings",
          primary: true,
          run: () => {
            for(const key of ['rulers','statusBar','grid','dropName','dropFolder'])this.prefs[key]=document.querySelector('#pref-'+key).checked;
            this.applyPrefs();
            this.prefs.keepExportTransparency=document.querySelector("#pref-export-alpha").checked;
            this.prefs.assetOwnLayer =
              document.querySelector("#pref-own-layer").checked;
            this.prefs.aspectLock =
              document.querySelector("#pref-aspect").checked;
            this.prefs.transparentSelection =
              document.querySelector("#pref-transparent").checked;
            this.prefs.selectionMode = document.querySelector("#pref-selection-mode").value;
            this.prefs.growCanvasOnPaste = document.querySelector("#pref-grow-paste").checked;
            this.prefs.smoothPreview =
              document.querySelector("#pref-smooth").checked;
            this.prefs.fillTolerance = Math.max(
              0,
              Math.min(
                100,
                Number(document.querySelector("#pref-tolerance").value),
              ),
            );
            const selected = this.doc.selectedObjects;
            if (selected.length && previousTransparency !== this.prefs.transparentSelection)
              this.doc.action("Selection transparency", () => {
                for (const o of selected)
                  o.transparentColor = this.prefs.transparentSelection
                    ? this.color2
                    : null;
              });
            this.savePrefs();
            this.closeDialog();
            this.changedUI();
          },
        },
      ],
    );
  }
  shortcutsDialog() {
    const actions=[...tools,...Object.keys(extraActions)];
    const bank=(name,title,values)=>`<fieldset><legend>${title}</legend><div class="shortcut-edit">${values.map((value,index)=>`<b>${name==='shift'?'Shift + ':''}${index}</b><select data-shortcut="${index}" data-bank="${name}">${actions.map(action=>`<option value="${action}" ${action===value?'selected':''}>${this.escape(extraActions[action]||labels[action])}</option>`).join('')}</select>`).join('')}</div></fieldset>`;
    this.dialog('Edit Shortcuts',`<p>Choose tools or actions. Shortcuts are inactive while typing; hold Shift to show the second bank.</p><div class="shortcut-banks">${bank('normal','Number keys',this.prefs.shortcuts)}${bank('shift','Shift + number keys',this.prefs.shiftShortcuts)}</div>`,[
      {label:'Reset defaults',run:()=>{for(const field of document.querySelectorAll('[data-shortcut]'))field.value=(field.dataset.bank==='shift'?defaultShiftShortcuts:defaultPrefs.shortcuts)[Number(field.dataset.shortcut)];}},
      {label:'Cancel',run:()=>this.closeDialog()},
      {label:'Save',primary:true,run:()=>{const banks={};for(const name of ['normal','shift']){const mapping=[...document.querySelectorAll(`[data-bank="${name}"]`)].map(field=>field.value);if(new Set(mapping.filter(value=>value!=='none')).size!==mapping.filter(value=>value!=='none').length){this.toast('Change duplicate assignments in the '+name+' bank.');return;}banks[name]=mapping;}this.prefs.shortcuts=banks.normal;this.prefs.shiftShortcuts=banks.shift;this.savePrefs();this.updateShortcutTable();this.closeDialog();}}
    ]);
  }
  async newDocument() {
    if (
      this.doc.dirty &&
      !(await this.confirm(
        "New image?",
        "Discard unsaved changes? Save a project first to keep your editable scene.",
      ))
    )
      return;
    this.doc = new PaintDocument(731, 411, () => this.changedUI());
    this.doc.layerTransparency=this.prefs?.layerTransparencyMode||'color2';
    this.currentFile = null;
    this.fileName = "Untitled";
    document.querySelector("#filename").value = this.fileName;
    this.editor.selectionRect = null;
    this.editor.viewport.scrollLeft = 0;
    this.editor.viewport.scrollTop = 0;
    this.changedUI();
  }
  fileURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error("Cannot read file."));
      r.readAsDataURL(file);
    });
  }
  async openBrowserFile(file) {
    try {
      if (
        this.doc.dirty &&
        !(await this.confirm(
          "Open image?",
          "Discard unsaved changes and open this file?",
        ))
      )
        return;
      if (file.name.toLowerCase().endsWith(".paintplus"))
        {document.querySelector("#export-format").value="paintplus";this.doc = await deserialize(await file.text(), () => this.changedUI());this.color2=this.doc.color2;this.color2Transparent=!!this.doc.color2Transparent;this.updateColors();}
      else {
        await this.loadImage(await this.fileURL(file));
        document.querySelector("#export-format").value="png";
      }
      this.currentFile = null;
      this.fileName = file.name.replace(/\.[^.]+$/, "");
      document.querySelector("#filename").value = this.fileName;
      this.doc.dirty = false;if(this.doc.transientSelection)this.doc.transientSelection.dirty=false;
      this.editor.selectionRect = null;
      this.changedUI();
      this.editor.fit();
    } catch (e) {
      this.toast(e.message);
    }
  }
  async loadImage(url) {
    const c = await imageCanvas(url);
    if (c.width * c.height > 64000000)
      throw new Error("Image exceeds the 64 million pixel limit.");
    this.doc = new PaintDocument(c.width, c.height, () => this.changedUI());this.doc.layerTransparency=this.prefs.layerTransparencyMode;
    this.doc.activeLayer.canvas = c;
    this.doc.dirty = false;if(this.doc.transientSelection)this.doc.transientSelection.dirty=false;
  }
  async open() {
    if (!window.desktop) {
      document.querySelector("#open-input").click();
      return;
    }
    if (
      this.doc.dirty &&
      !(await this.confirm(
        "Open image?",
        "Discard unsaved changes and open another file?",
      ))
    )
      return;
    const file = await window.desktop.open();
    if (!file) return;
    await this.openDesktopFile(file);
  }
  async openDesktopFile(file) {
    if (file.project){
      this.doc = await deserialize(file.project, () => this.changedUI());this.color2=this.doc.color2;this.color2Transparent=!!this.doc.color2Transparent;this.updateColors();
    }
    else await this.loadImage(file.url);
    this.currentFile = file.path;
    this.fileName = file.path
      .split(/[\\/]/)
      .pop()
      .replace(/\.[^.]+$/, "");
    document.querySelector("#filename").value = this.fileName;
    document.querySelector("#export-format").value = file.project
      ? "paintplus"
      : /\.jpe?g$/i.test(file.path)
        ? "jpg"
        : /\.bmp$/i.test(file.path)
          ? "bmp"
          : /\.webp$/i.test(file.path)
            ? "webp"
            : "png";
    this.doc.dirty = false;if(this.doc.transientSelection)this.doc.transientSelection.dirty=false;
    this.editor.selectionRect = null;
    this.changedUI();
    this.editor.fit();
  }
  async exportBytes(format) {
    this.textEditor.finish();this.letteringEditor?.finish();
    if (format === "paintplus")
      return new TextEncoder().encode(serialize(this.doc));
    const out = canvas(this.doc.width, this.doc.height),
      ctx = out.getContext("2d");
    if (format === "jpg" || format === "bmp" || !this.prefs.keepExportTransparency) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, out.width, out.height);
    }
    for (const [index,l] of this.doc.layers.entries())
      if (l.visible) {
        ctx.drawImage(this.doc.layerKey(l)?colorKey(l.canvas,this.doc.layerKey(l)):l.canvas, 0, 0);
        for (const o of l.objects) {
          let source = o.transparentColor
            ? colorKey(o.source, o.transparentColor)
            : o.source;
          const key=this.doc.layerKey(l);if(key&&o.transparentColor!==key)source=colorKey(source,key);
          const resized = await resample(
            source,
            o.width,
            o.height,
            samplingMode(o),
          );
          drawObject(ctx, {
            ...o,
            source: resized,
            transparentColor: null,
            smoothPreview: true,
          });
        }
      }
    if (format === "bmp") return bmpBytes(out);
    const mime =
      format === "jpg"
        ? "image/jpeg"
        : format === "webp"
          ? "image/webp"
          : "image/png";
    const blob = await new Promise((resolve) =>
      out.toBlob(resolve, mime, 0.94),
    );
    if (!blob) throw new Error("Could not encode image.");
    return new Uint8Array(await blob.arrayBuffer());
  }
  download(bytes, name, format) {
    const blob = new Blob([bytes], {
        type:
          format === "paintplus"
            ? "application/json"
            : format === "jpg"
              ? "image/jpeg"
              : "image/" + format,
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name + "." + format;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async save(saveAs = false, forceFormat = null) {
    const format =
        forceFormat || document.querySelector("#export-format").value,
      name = document.querySelector("#filename").value.trim() || "Untitled",
      bytes = await this.exportBytes(format);
    if (window.desktop) {
      const result = await window.desktop.save({
        format,
        name,
        bytes,
        quick: false,
        path: !saveAs ? this.currentFile : null,
      });
      if (!result) return;
      this.currentFile = result.path;
      this.toast("Saved " + result.name);
    } else {
      this.download(bytes, name, format);
      this.toast("Downloaded " + name + "." + format);
    }
    this.doc.dirty = false;if(this.doc.transientSelection)this.doc.transientSelection.dirty=false;
    this.changedUI();
  }
  setSessionFolder(folder) {
    this.sessionFolder=folder;
    document.querySelector('[data-action=choose-output]').title='Quick Save this session · '+folder;
  }
  async chooseOutput() {
    if (window.desktop) {
      const dir = await window.desktop.chooseFolder("output");
      if (dir) {
        this.sessionFolder=null;
        document.querySelector('[data-action=choose-output]').title='Quick Save folder · '+dir.path;
        this.settings.outputFolder = dir.path;
        document.querySelector("#output-folder").textContent = dir.path;
        document.querySelector("#output-folder").title = dir.path;
      }
    } else if ("showDirectoryPicker" in window) {
      try {
        this.outputHandle = await showDirectoryPicker({ mode: "readwrite" });
        document.querySelector("#output-folder").textContent =
          this.outputHandle.name;
      } catch (e) {
        if (e.name !== "AbortError") this.toast(e.message);
      }
    } else
      this.toast(
        "Folder-based Quick Save is available in the Windows desktop application. This preview downloads images.",
      );
  }
  async quickSave(replace = false) {
    const format = document.querySelector("#export-format").value,
      name = document.querySelector("#filename").value.trim();
    if (
      !name ||
      /[<>:"/\\|?*\x00-\x1f]/.test(name) ||
      /[. ]$/.test(name) ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
    ) {
      this.toast("Enter a valid Windows filename.");
      return;
    }
    if (window.desktop && !this.sessionFolder && !this.settings.outputFolder) {
      await this.chooseOutput();
      if (!this.settings.outputFolder) return;
    }
    const bytes = await this.exportBytes(format);
    if (window.desktop) {
      const result = await window.desktop.save({
        format,
        name,
        bytes,
        quick: true, replace,
      });
      this.toast("Quick Saved " + result.name);
    } else if (this.outputHandle) {
      let index = 1,
        fileName = name + "." + format;
      while (!replace) {
        try {
          await this.outputHandle.getFileHandle(fileName);
          fileName = name + " (" + ++index + ")." + format;
        } catch (e) {
          if (e.name !== "NotFoundError") throw e;
          break;
        }
      }
      const handle = await this.outputHandle.getFileHandle(fileName, {
          create: true,
        }),
        stream = await handle.createWritable();
      await stream.write(bytes);
      await stream.close();
      this.toast("Quick Saved " + fileName);
    } else {
      this.download(bytes, name, format);
      this.toast(
        "Downloaded " +
          name +
          "." +
          format +
          " · Choose a folder in the desktop app for Quick Save.",
      );
    }
    document.querySelector("#size-status span").textContent =
      "Saved · " + (bytes.length / 1024 / 1024).toFixed(2) + " MB";
    if (format === "paintplus") {
      this.doc.dirty = false;if(this.doc.transientSelection)this.doc.transientSelection.dirty=false;
      this.changedUI();
    }
    return bytes;
  }
  async copy() {
    let source;
    if (this.doc.selectedObjects.length) {
      const b = axisBounds(this.doc.selectedObjects);
      source = canvas(
        Math.max(1, Math.ceil(b.width)),
        Math.max(1, Math.ceil(b.height)),
      );
      const ctx = source.getContext("2d");
      ctx.translate(-b.x, -b.y);
      for (const layer of this.doc.layers)for(const o of layer.objects)if(this.doc.selected.includes(o.id))drawObject(ctx,o,true,this.doc.layerKey(layer));
    } else {
      source = this.doc.composite();
    }
    this.clipboard = cloneCanvas(source);
    const external = canvas(source.width, source.height), externalContext = external.getContext('2d');
    externalContext.fillStyle = this.color2;externalContext.fillRect(0, 0, source.width, source.height);externalContext.drawImage(source, 0, 0);
    if (window.desktop) await window.desktop.copyImage(external.toDataURL());
    else if (navigator.clipboard?.write) {
      try {
        const blob = await new Promise((r) => external.toBlob(r));
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
      } catch {
        this.toast(
          "Copied inside PaintPlus. System clipboard access is available in the desktop application.",
        );
      }
    }
    this.toast("Copied image");
    return true;
  }
  insertionOptions() {
    return {transparentColor: this.prefs.transparentSelection && !this.color2Transparent ? this.color2 : null};
  }
  async paste() {
    let source;
    if (window.desktop) {
      const data = await window.desktop.pasteImage();
      if (data) source = await imageCanvas(data);
    } else if (navigator.clipboard?.read) {
      try {
        for (const item of await navigator.clipboard.read())
          for (const type of item.types)
            if (type.startsWith("image/")) {
              source = await imageCanvas(
                await this.fileURL(await item.getType(type)),
              );
              break;
            }
      } catch {}
    }
    source = source || this.clipboard;
    if (!source) {
      this.toast("The clipboard does not contain an image.");
      return;
    }
    this.finishSelection();
    this.doc.transaction('Paste image', () => {
      const viewport = this.editor.viewport.getBoundingClientRect(), stage = this.editor.stage.getBoundingClientRect();
      const origin = (offset, size, limit) => Math.min(Math.max(0, Math.ceil(offset / this.zoom)),
        this.prefs.growCanvasOnPaste ? Math.max(0,16384-size) : limit-1);
      const x = origin(viewport.left-stage.left, source.width, this.doc.width);
      const y = origin(viewport.top-stage.top, source.height, this.doc.height);
      if (this.prefs.growCanvasOnPaste && (x+source.width > this.doc.width || y+source.height > this.doc.height))
        this.doc.resizeCanvas(Math.max(x+source.width, this.doc.width), Math.max(y+source.height, this.doc.height), this.color2);
      this.doc.insert(source, "Pasted image", this.prefs.assetOwnLayer, {x,y,...this.insertionOptions()});
    });
    this.setTool("move",{preserveSelection:true});
    this.changedUI();
  }
  resizeDialog() {
    const selected = this.doc.selectedObjects;
    if (!selected.length) {
      this.resizeImageDialog();
      return;
    }
    if (
      this.doc.layers.some(
        (l) =>
          l.locked && l.objects.some((o) => this.doc.selected.includes(o.id)),
      )
    ) {
      this.toast("Unlock selected layers before transforming.");
      return;
    }
    const b = { ...selectionBounds(selected) },
      originals = selected.map((o) => ({ ...o })),
      before = this.doc.metadata();
    let applied = false, transparencyEdited = false;
    const keyColor = this.color2;
    const restore = () => {
      if (!applied) {
        for (const original of originals) {
          const o = this.doc.objects.find((o) => o.id === original.id);
          if (o) Object.assign(o, original);
        }
        this.editor.requestRender();
      }
    };
    this.dialog(
      "Resize & Rotate",
      `<div class="form-row"><label for="resize-width">Width:</label><input id="resize-width" type="number" min="1" max="16384" value="${Math.round(b.width)}"><span id="width-unit" hidden>px</span><select id="resize-units" aria-label="Resize units"><option value="pixels">px</option><option value="percent">%</option></select></div><div class="form-row"><label for="resize-height">Height:</label><input id="resize-height" type="number" min="1" max="16384" value="${Math.round(b.height)}"><span id="height-unit">px</span></div><label class="check-row"><input id="resize-aspect" type="checkbox" ${this.prefs.aspectLock ? "checked" : ""}> Maintain aspect ratio</label><div class="form-row"><label>Rotate:</label><input id="resize-angle" type="number" step="1" value="${Math.round(b.angle)}"><span>°</span></div><div class="rotate-buttons">${[
        ["rotate", "90° left", -90],
        ["rotateRight", "90° right", 90],
        ["rotate", "180°", 180],
      ]
        .map(
          ([i, t, v]) =>
            `<button data-angle="${v}">${icon(i, 25)}<span>${t}</span></button>`,
        )
        .join(
          "",
        )}<button id="resize-flipH">${icon("flipH", 25)}<span>Flip H</span></button><button id="resize-flipV">${icon("flipV", 25)}<span>Flip V</span></button></div><div class="form-row"><label>Resampling:</label><select id="resize-quality"><option value="lanczos">High quality (Lanczos)</option><option value="nearest">Nearest neighbour</option></select></div><label class="check-row"><input id="resize-smooth" type="checkbox" ${this.prefs.smoothPreview ? "checked" : ""}> Smooth preview while resizing</label><label class="check-row"><input id="resize-key" type="checkbox" ${selected.every((o) => o.transparentColor) ? "checked" : ""}> Color 2 is transparent</label>`,
      [
        {
          label: "Cancel",
          run: () => {
            restore();
            this.closeDialog();
          },
        },
        {
          label: "Apply",
          primary: true,
          run: () => {
            const w = Number(document.querySelector("#resize-width").value),
              h = Number(document.querySelector("#resize-height").value);
            const pixelWidth =
              document.querySelector("#resize-units").value === "percent"
                ? (b.width * w) / 100
                : w;
            const pixelHeight =
              document.querySelector("#resize-units").value === "percent"
                ? (b.height * h) / 100
                : h;
            if (
              !Number.isFinite(pixelWidth) ||
              !Number.isFinite(pixelHeight) ||
              pixelWidth < 1 ||
              pixelHeight < 1 ||
              pixelWidth > 16384 ||
              pixelHeight > 16384 ||
              pixelWidth * pixelHeight > 64000000
            )
              throw new Error(
                "Enter valid dimensions, up to 16,384 px per side and 64 million pixels.",
              );
            preview();
            const after = this.doc.metadata();
            applied = true;
            this.recordTransform(before,'Resize & Rotate');
            this.prefs.aspectLock =
              document.querySelector("#resize-aspect").checked;
            this.prefs.smoothPreview =
              document.querySelector("#resize-smooth").checked;
            this.savePrefs();
            this.closeDialog();
          },
        },
      ],
      { floating: true, onCancel: restore, cleanup: restore },
    );
    const w = document.querySelector("#resize-width"),
      h = document.querySelector("#resize-height"),
      angle = document.querySelector("#resize-angle"),
      units = document.querySelector("#resize-units"),
      ratio = b.width / b.height;
    document.querySelector("#resize-quality").value =
      selected[0].resampling || "lanczos";
    const keyControl = document.querySelector("#resize-key");
    keyControl.indeterminate = selected.some(o => !!o.transparentColor) && !selected.every(o => !!o.transparentColor);
    const preview = () => {
      let nw = Number(w.value),
        nh = Number(h.value);
      if (units.value === "percent") {
        nw = (b.width * nw) / 100;
        nh = (b.height * nh) / 100;
      }
      if (
        !Number.isFinite(nw) ||
        !Number.isFinite(nh) ||
        nw < 1 ||
        nh < 1 ||
        nw > 16384 ||
        nh > 16384 ||
        nw * nh > 64000000
      )
        return;
      const newAngle = Number(angle.value) || 0,
        delta = ((newAngle - b.angle) * Math.PI) / 180;
      for (const original of originals) {
        const o = this.doc.objects.find((o) => o.id === original.id);
        if (!o) continue;
        if (originals.length === 1) {
          o.x=original.x;o.y=original.y;o.pixelSnapX=original.pixelSnapX||0;o.pixelSnapY=original.pixelSnapY||0;
          if(nw!==original.width||nh!==original.height){o.pixelSnapX=0;o.pixelSnapY=0;}
          o.width = nw;
          o.height = nh;
          o.angle = newAngle;snapQuarterTurn(o);
        } else {
          const cx = b.x + b.width / 2,
            cy = b.y + b.height / 2,
            dx = ((original.x + original.width / 2 - cx) * nw) / b.width,
            dy = ((original.y + original.height / 2 - cy) * nh) / b.height;
          o.width = (original.width * nw) / b.width;
          o.height = (original.height * nh) / b.height;
          o.x =
            b.x +
            nw / 2 +
            dx * Math.cos(delta) -
            dy * Math.sin(delta) -
            o.width / 2;
          o.y =
            b.y +
            nh / 2 +
            dx * Math.sin(delta) +
            dy * Math.cos(delta) -
            o.height / 2;
          o.angle = original.angle + newAngle;
        }
        o.resampling = document.querySelector("#resize-quality").value;
        o.transparentColor = transparencyEdited
          ? (keyControl.checked ? keyColor : null)
          : original.transparentColor;
        o.smoothPreview = document.querySelector("#resize-smooth").checked;
        if (["shape", "text","lettering"].includes(o.type)) {
          this.doc.assertAllocation(Math.ceil(nw) * Math.ceil(nh) * 12);
          if (o.type === "text") {const offset=o.bubble&&o.bubbleShadow?Math.round(o.shadowOffset||0):0;o.textBoxWidth=Math.max(30,Math.round(o.width)-offset);o.minHeight=Math.max(1,Math.round(o.height)-offset);}
          if(o.type==='lettering'){o.textBoxWidth=Math.max(30,Math.round(o.width));o.minHeight=Math.max(1,Math.round(o.height));}
          refreshEditable(o);
        }
      }
      this.editor.requestRender();
    };
    w.oninput = () => {
      if (document.querySelector("#resize-aspect").checked)
        h.value =
          units.value === "percent"
            ? w.value
            : Math.max(1, Math.round(Number(w.value) / ratio));
      preview();
    };
    h.oninput = () => {
      if (document.querySelector("#resize-aspect").checked)
        w.value =
          units.value === "percent"
            ? h.value
            : Math.max(1, Math.round(Number(h.value) * ratio));
      preview();
    };
    angle.oninput = preview;
    units.onchange = () => {
      w.value = units.value === "percent" ? 100 : Math.round(b.width);
      h.value = units.value === "percent" ? 100 : Math.round(b.height);
      document.querySelector("#width-unit").textContent =
        units.value === "percent" ? "%" : "px";
      document.querySelector("#height-unit").textContent =
        units.value === "percent" ? "%" : "px";
      preview();
    };
    for (const btn of document.querySelectorAll("[data-angle]"))
      btn.onclick = () => {
        angle.value = Number(angle.value) + Number(btn.dataset.angle);
        preview();
      };
    document.querySelector("#resize-flipH").onclick = () => {
      for (const o of this.doc.selectedObjects) o.flipH = !o.flipH;
      this.editor.requestRender();
    };
    document.querySelector("#resize-flipV").onclick = () => {
      for (const o of this.doc.selectedObjects) o.flipV = !o.flipV;
      this.editor.requestRender();
    };
    keyControl.onchange = () => {
      transparencyEdited = true;
      keyControl.indeterminate = false;
      preview();
    };
    for (const control of ["resize-quality", "resize-smooth"])
      document.querySelector("#" + control).onchange = preview;
  }
  canvasDialog() {
    this.dialog(
      "Canvas properties",
      `<div class="form-row"><label>Width:</label><input id="dialog-canvas-width" type="number" min="1" max="16384" value="${this.doc.width}"> px</div><div class="form-row"><label>Height:</label><input id="dialog-canvas-height" type="number" min="1" max="16384" value="${this.doc.height}"> px</div><p>Changes the canvas boundary. Image content retains its size. New background pixels use Color 2.</p>`,
      [
        { label: "Cancel", run: () => this.closeDialog() },
        {
          label: "Resize canvas",
          primary: true,
          run: () => {
            const w = Number(document.querySelector("#dialog-canvas-width").value),
              h = Number(document.querySelector("#dialog-canvas-height").value);
            if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1)
              throw new Error("Enter positive whole pixel dimensions.");
            this.doc.resizeCanvas(w, h, this.color2);
            this.closeDialog();
          },
        },
      ],
    );
  }
  resizeImageDialog() {
    const sw = this.doc.width,
      sh = this.doc.height;
    this.dialog(
      "Resize image",
      `<div class="form-row"><label>Width:</label><input id="image-width" type="number" min="1" max="16384" value="${sw}"> px</div><div class="form-row"><label>Height:</label><input id="image-height" type="number" min="1" max="16384" value="${sh}"> px</div><label class="check-row"><input id="image-aspect" type="checkbox" checked> Maintain aspect ratio</label><div class="form-row"><label>Resampling:</label><select id="image-resample"><option value="lanczos">Lanczos</option><option value="nearest">Nearest neighbour</option></select></div><p>Resizes all layers and the canvas. For canvas boundaries only, use File → Image properties.</p>`,
      [
        { label: "Cancel", run: () => this.closeDialog() },
        {
          label: "Resize",
          primary: true,
          run: async () => {
            const w = Math.round(
                Number(document.querySelector("#image-width").value),
              ),
              h = Math.round(
                Number(document.querySelector("#image-height").value),
              ),
              quality = document.querySelector("#image-resample").value;
            if (w < 1 || h < 1 || w > 16384 || h > 16384 || w * h > 64000000)
              throw new Error("Invalid image size.");
            this.closeDialog();
            await this.runBusy("Resizing image…", async () => {
              this.doc.assertAllocation(w * h * (this.doc.layers.length + 2) * 4 + sw * sh * 4 + w * sh * (quality === "nearest" ? 0 : 16) + w * h * 4);
              const layers = [];
              for (const [index,l] of this.doc.layers.entries())
                layers.push({
                  ...l,
                  canvas: await resample(this.doc.layerKey(l)?colorKey(l.canvas,this.doc.layerKey(l)):l.canvas, w, h, quality),
                  objects: l.objects.map((o) => ({
                    ...o,
                    x: (o.x * w) / sw,
                    y: (o.y * h) / sh,
                    width: (o.width * w) / sw,
                    height: (o.height * h) / sh,pixelSnapX:0,pixelSnapY:0,
                  })),
                });
              this.doc.action(
                "Resize image",
                () => {
                  this.doc.width = w;
                  this.doc.height = h;
                  this.doc.layers = layers;
                },
                sw * sh * this.doc.layers.length * 4,
              );
            });
          },
        },
      ],
    );
    const w = document.querySelector("#image-width"),
      h = document.querySelector("#image-height");
    w.oninput = () => {
      if (document.querySelector("#image-aspect").checked)
        h.value = Math.round((Number(w.value) * sh) / sw);
    };
    h.oninput = () => {
      if (document.querySelector("#image-aspect").checked)
        w.value = Math.round((Number(h.value) * sw) / sh);
    };
  }
  rotate(degrees) {
    if (!this.selectedEditable()) return;
    if (this.doc.selectedObjects.length) {
      const b = selectionBounds(this.doc.selectedObjects),
        cx = b.x + b.width / 2,
        cy = b.y + b.height / 2,
        r = (degrees * Math.PI) / 180;
      this.doc.action("Rotate objects", () => {
        for (const o of this.doc.selectedObjects) {
          const dx = o.x + o.width / 2 - cx,
            dy = o.y + o.height / 2 - cy;
          o.x = cx + dx * Math.cos(r) - dy * Math.sin(r) - o.width / 2;
          o.y = cy + dx * Math.sin(r) + dy * Math.cos(r) - o.height / 2;
          o.angle += degrees;snapQuarterTurn(o);
        }
      });
    } else {
      const oldW = this.doc.width,
        oldH = this.doc.height,
        swap = Math.abs(degrees) % 180 === 90,
        w = swap ? oldH : oldW,
        h = swap ? oldW : oldH;
      this.doc.assertAllocation(w * h * (this.doc.layers.length + 2) * 4);
      this.doc.action(
        "Rotate image",
        () => {
          this.doc.layers = this.doc.layers.map((l) => {
            const c = canvas(w, h),
              ctx = c.getContext("2d");
            ctx.translate(w / 2, h / 2);
            ctx.rotate((degrees * Math.PI) / 180);ctx.imageSmoothingEnabled=false;
            ctx.drawImage(l.canvas, -oldW / 2, -oldH / 2);
            return {
              ...l,
              canvas: c,
              objects: l.objects.map((o) => {
                const r = (degrees * Math.PI) / 180,
                  dx = o.x + o.width / 2 - oldW / 2,
                  dy = o.y + o.height / 2 - oldH / 2;
                return {
                  ...o,
                  x: w / 2 + dx * Math.cos(r) - dy * Math.sin(r) - o.width / 2,
                  y: h / 2 + dx * Math.sin(r) + dy * Math.cos(r) - o.height / 2,
                  angle: o.angle + degrees,pixelSnapX:0,pixelSnapY:0,
                };
              }),
            };
          });
          this.doc.width = w;
          this.doc.height = h;
        },
        oldW * oldH * this.doc.layers.length * 4,
      );
    }
    this.changedUI();
  }
  flip(axis) {
    if (!this.selectedEditable()) return;
    if (this.doc.selectedObjects.length) {
      const bounds = selectionBounds(this.doc.selectedObjects);
      this.doc.action("Flip objects", () => {
        for (const o of this.doc.selectedObjects) {
          if (axis === "H") {
            o.flipH = !o.flipH;
            o.x = bounds.x + bounds.width - (o.x - bounds.x) - o.width;
          } else {
            o.flipV = !o.flipV;
            o.y = bounds.y + bounds.height - (o.y - bounds.y) - o.height;
          }
        }
      });
    } else {
      this.doc.assertAllocation(this.doc.width * this.doc.height * this.doc.layers.length * 4);
      this.doc.action(
        "Flip image",
        () => {
          this.doc.layers = this.doc.layers.map((l) => {
            const c = canvas(this.doc.width, this.doc.height),
              ctx = c.getContext("2d");
            ctx.translate(
              axis === "H" ? this.doc.width : 0,
              axis === "V" ? this.doc.height : 0,
            );
            ctx.scale(axis === "H" ? -1 : 1, axis === "V" ? -1 : 1);
            ctx.drawImage(l.canvas, 0, 0);
            return {
              ...l,
              canvas: c,
              objects: l.objects.map((o) => ({
                ...o,
                x: axis === "H" ? this.doc.width - o.x - o.width : o.x,
                y: axis === "V" ? this.doc.height - o.y - o.height : o.y,
                flipH: axis === "H" ? !o.flipH : o.flipH,
                flipV: axis === "V" ? !o.flipV : o.flipV,
              })),
            };
          });
        },
        this.doc.width * this.doc.height * this.doc.layers.length * 4,
      );
    }
    this.changedUI();
  }
  editText(object = null, point = { x: 20, y: 20 }) {
    if(object?.type==='lettering'){this.letteringEditor.begin(object);return;}
    this.letteringEditor.finish();this.textEditor.begin(object, { ...point, width: 260, height: 60 });
  }
  async removeBackground() {
    this.textEditor.finish();this.letteringEditor?.finish();
    let object = this.doc.selectedObjects[0];
    if (this.doc.selectedObjects.length > 1) {
      this.toast("Select one image or selection to remove its background.");
      return;
    }
    if (!object) {
      if (this.doc.activeLayer.locked) {
        this.toast("Unlock the active layer or select an image object.");
        return;
      }
      const layer = this.doc.activeLayer;
      object = {};
      Object.defineProperty(object, "source", {
        get: () => layer.canvas,
        set: (c) => {
          layer.canvas = c;
        },
      });
    }
    if (this.doc.layers.some((l) => l.locked && l.objects.includes(object))) {
      this.toast("Unlock this layer first.");
      return;
    }
    try {
      this.doc.assertAllocation(object.source.width * object.source.height * 32 + 96 * 1024 * 1024);
      const original = object.source;
      const { source, confidence } = await this.runBusy(
        "Preparing offline background removal…",
        () =>
          new Promise((resolve, reject) => {
            const worker = new Worker(
              new URL("./core/ai.worker.js", import.meta.url),
              { type: "module" },
            );
            const data = object.source
              .getContext("2d")
              .getImageData(
                0,
                0,
                object.source.width,
                object.source.height,
              ).data;
            worker.onmessage = ({ data: m }) => {
              if (m.stage) {
                this.toast(m.stage, 600000);
                return;
              }
              worker.terminate();
              if (m.error) reject(new Error(m.error));
              else {
                const c = canvas(m.width, m.height);
                c.getContext("2d").putImageData(
                  new ImageData(
                    new Uint8ClampedArray(m.pixels),
                    m.width,
                    m.height,
                  ),
                  0,
                  0,
                );
                resolve({ source: c, confidence: new Float32Array(m.confidence) });
              }
            };
            worker.onerror = (e) => {
              worker.terminate();
              reject(new Error(e.message));
            };
            worker.postMessage(
              {
                pixels: data.buffer,
                width: object.source.width,
                height: object.source.height,
                model: new URL("models/u2netp.onnx", document.baseURI).href,
                runtime: new URL("ort/", document.baseURI).href,
              },
              [data.buffer],
            );
          }),
      );
      this.doc.action("AI Remove Background", () => {
        object.source = source;
        if(object.id)object.aiCutout = true;
        else this.doc.activeLayer.aiCutout=true;
        object.transparentColor = null;
      });
      this.tool = this.selectionOrigin||"select";
      this.changedUI();
      this.toast("Background removed locally. Undo restores the original.");
      this.refineAlphaDialog(object, original, confidence);
    } catch (e) {
      this.toast("Background removal failed: " + e.message, 9000);
    }
  }
  refineAlphaDialog(object, originalPixels, confidence) {
    const initial = object.source, originalData = originalPixels.getContext('2d').getImageData(0, 0, originalPixels.width, originalPixels.height);
    let applied = false;
    this.dialog('Refine background mask',
      `<p>Drag this panel aside and zoom the canvas to inspect the edges. Lower the threshold to recover weak details. The local model may need manual cleanup.</p><div class="prefs-row"><label>Threshold <output id="alpha-threshold-value">10%</output></label><input id="alpha-threshold" type="range" min="-1" max="100" step="0.01" value="10"></div><div class="prefs-row"><label>Softness <output id="alpha-softness-value">0%</output></label><input id="alpha-softness" type="range" min="0" max="100" step="0.1" value="0"></div><label class="check-row"><input id="alpha-hard" type="checkbox" checked> Hard opaque edges</label><p>Refinement always starts from the original pixels and model confidence. Cancel keeps the initial result.</p>`,
      [{ label: 'Cancel', run: () => { this.closeDialog();this.changedUI(); } },
       { label: 'Apply', primary: true, run: () => { const output = object.source;object.source = initial;this.doc.action('Refine alpha', () => { object.source = output; });applied = true;this.closeDialog(); } }],
      { floating: true, nonmodal: true, cleanup: () => { if (!applied) object.source = initial;this.editor.requestRender(); } });
    const refine = () => {
      const threshold = Number(document.querySelector('#alpha-threshold').value) / 100,
        softness = document.querySelector('#alpha-hard').checked ? 0 : Number(document.querySelector('#alpha-softness').value) / 100;
      document.querySelector('#alpha-threshold-value').value = (threshold * 100).toFixed(2) + '%';
      document.querySelector('#alpha-softness-value').value = (softness * 100).toFixed(1) + '%';
      const source = canvas(initial.width, initial.height);
      source.getContext('2d').putImageData(new ImageData(foregroundPixels(originalData.data, confidence, threshold, softness), source.width, source.height), 0, 0);
      object.source = source;this.editor.requestRender();
    };
    document.querySelector('#alpha-threshold').oninput = refine;
    document.querySelector('#alpha-softness').oninput = () => { document.querySelector('#alpha-hard').checked = Number(document.querySelector('#alpha-softness').value) === 0;refine(); };
    document.querySelector('#alpha-hard').onchange = refine;
  }
  selectedEditable() {
    if (
      this.doc.layers.some(
        (l) =>
          l.locked && l.objects.some((o) => this.doc.selected.includes(o.id)),
      )
    ) {
      this.toast("Unlock selected layers first.");
      return false;
    }
    return true;
  }
  selectAll() {
    if(this.tool==='wand'){this.doc.assertAllocation(this.doc.width*this.doc.height*24);this.editor.applyWand(new Uint8Array(this.doc.width*this.doc.height).fill(1));return;}
    this.doc.selected = this.doc.layers
      .filter((l) => !l.locked && l.visible)
      .flatMap((l) => l.objects.map((o) => o.id));
    if (!this.doc.selected.length) {
      if (this.doc.activeLayer.locked) {
        this.toast("Unlock the active layer before selecting its pixels.");
        return;
      }
      this.doc.selectRegion(
        { x: 0, y: 0, width: this.doc.width, height: this.doc.height },
        null,
        this.prefs.transparentSelection && !this.color2Transparent ? this.color2 : null,
        this.paintColor(2),
      );
    }
    this.tool = this.selectionOrigin||"select";
    this.changedUI();
  }
  async demo() {
    if (
      this.doc.dirty &&
      !(await this.confirm(
        "Open example scene?",
        "Discard unsaved changes and load the bundled example?",
      ))
    )
      return;
    await this.runBusy("Opening example scene…", async () => {
      const landscape = await imageCanvas(
        new URL("demo/landscape.png", document.baseURI).href,
      );
      const c = await resample(landscape, 1200, 800);
      this.doc = new PaintDocument(c.width, c.height, () => this.changedUI());this.doc.layerTransparency=this.prefs.layerTransparencyMode;
      this.doc.activeLayer.canvas = c;
      this.doc.activeLayer.locked = true;
      const hero = await this.library.insert("hero");
      if (hero) {
        hero.x = 180;
        hero.y = 285;
        hero.width = 260;
        hero.height = (hero.source.height * 260) / hero.source.width;
      }
      const cat = await this.library.insert("cat");
      if (cat) {
        cat.x = 820;
        cat.y = 565;
        cat.width = 180;
        cat.height = (cat.source.height * 180) / cat.source.width;
        cat.angle = 9;
      }
      const foreground = this.doc.addLayer("Foreground");
      foreground.objects = [];
      this.doc.layers.splice(this.doc.layers.indexOf(foreground), 1);
      this.doc.layers.splice(1, 0, foreground);
      if (hero) {
        this.doc.activeLayerId = this.doc.layers.find((l) =>
          l.objects.includes(hero),
        ).id;
        this.doc.selected = [hero.id];
      }
      this.doc.history.clear();
      this.doc.dirty = false;if(this.doc.transientSelection)this.doc.transientSelection.dirty=false;
      this.fileName = "MyScene";
      document.querySelector("#filename").value = this.fileName;
      this.tool = this.selectionOrigin||"select";
      this.currentFile = null;
    });
    this.editor.fit();
    this.changedUI();
  }
  help() {
    this.dialog(
      "Welcome to PaintPlus",
      `<div class="help-copy"><p>A local Paint-style editor with raster layers and editable images. Start with a blank canvas, open a picture, or explore File → Open example scene.</p><dl><dt>Draw</dt><dd>Choose a tool, a palette color and Size. Right-drag uses Color 2.</dd><dt>Insert an asset</dt><dd>Double-click its thumbnail. It starts at (0,0), at its original size.</dd><dt>Transform</dt><dd>Drag handles to resize, the circular handle to rotate. Resize opens exact dimensions.</dd><dt>Canvas boundary</dt><dd>Drag the right, bottom, or bottom-right white handle.</dd><dt>Keep editable work</dt><dd>File → Save editable project stores layers, original images and text.</dd><dt>Export</dt><dd>Choose PNG, JPEG, BMP or WebP near Quick Save. Image exports flatten visible layers.</dd><dt>Group</dt><dd>Ctrl-click objects or layers, then Group. Ctrl+G groups; Ctrl+Shift+G ungroups.</dd><dt>Brush width</dt><dd>Ctrl+Numpad Plus / Minus changes width by exactly one pixel.</dd><dt>Commit object</dt><dd>Press Enter or click Commit. Future resize then edits raster pixels.</dd><dt>Undo / redo</dt><dd>Ctrl+Z / Ctrl+Y. History holds up to 80 actions and 128 MB.</dd><dt>Asset removal</dt><dd>Right-click → Remove from library. Original files are never deleted.</dd><dt>Offline AI</dt><dd>Select an image and click AI Remove Background. CPU inference stays on your computer.</dd></dl><p>PNG preserves alpha; JPEG and BMP use a white matte. Save an editable project before closing.</p></div>`,
      [{ label: "Close", primary: true, run: () => this.closeDialog() }],
    );
  }
  async desktopSmoke() {
    const c = canvas(64, 80);
    c.getContext("2d").fillStyle = "#1847f1";
    c.getContext("2d").fillRect(0, 0, 64, 80);
    this.doc.insert(c, "Native clipboard smoke");
    await this.copy();
    const data = await window.desktop.pasteImage();
    const pasted = await imageCanvas(data);
    const clipboardOK = pasted.width === 64 && pasted.height === 80;
    const bytes = await this.exportBytes("png");
    const first = await window.desktop.save({
      name: "PaintPlus-smoke",
      format: "png",
      bytes,
      quick: true,
    });
    const second = await window.desktop.save({
      name: "PaintPlus-smoke",
      format: "png",
      bytes,
      quick: true,
    });
    const hero = await imageCanvas(
      new URL("demo/hero.png", document.baseURI).href,
    );
    const aiInput = canvas(256, 256),
      aiContext = aiInput.getContext("2d");
    aiContext.fillStyle = "#ffffff";
    aiContext.fillRect(0, 0, 256, 256);
    aiContext.drawImage(hero, 45, 12, 165, 230);
    this.doc.insert(aiInput, "Packaged AI smoke");
    await this.removeBackground();
    const aiOutput = this.doc.selectedObjects[0].source;
    const aiInferenceOK =
      aiOutput.getContext("2d").getImageData(0, 0, 1, 1).data[3] < 10 &&
      !!document.querySelector('[aria-label="Refine background mask"]');
    this.closeDialog();
    const project = await this.exportBytes("paintplus");
    const savedProject = await window.desktop.save({
      name: "PaintPlus-project-smoke",
      format: "paintplus",
      bytes: project,
      quick: true,
    });
    return {
      clipboardOK,
      aiInferenceOK,
      first,
      second,
      collisionOK: first.path !== second.path,
      project: savedProject,
      projectBytes: project.length,
      protocol: location.protocol,
      aiModel: await fetch(
        new URL("models/u2netp.onnx", document.baseURI),
      ).then((r) => r.ok),
    };
  }
}
const app = await new PaintPlus().init();
window.paintplus = app;
window.dispatchEvent(new Event("paintplus:ready"));
