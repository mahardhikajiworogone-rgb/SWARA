// SWARA READ V2 — Gemini two-speaker TTS
// POST { turns:[{speaker,text,style?}], narratorVoice, characterVoice }
module.exports = async function handler(req,res){
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS') return res.status(200).end();
  var key=process.env.GEMINI_API_KEY;
  if(req.method==='GET') return res.status(200).json({status:'ok',hasKey:!!key,mode:'gemini-two-speaker-tts',hint:'POST {turns,narratorVoice,characterVoice}'});
  if(req.method!=='POST') return res.status(405).json({error:'Method not allowed, use POST'});
  if(!key) return res.status(503).json({error:'GEMINI_API_KEY belum diset di Vercel Environment Variables.'});
  var body={};
  try{body=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});}catch(e){return res.status(400).json({error:'Format JSON tidak valid.'});}
  var allowed=['Kore','Puck','Charon','Fenrir','Aoede','Leda','Orus','Zephyr'];
  var narratorVoice=allowed.includes(body.narratorVoice)?body.narratorVoice:'Kore';
  var characterVoice=allowed.includes(body.characterVoice)?body.characterVoice:'Puck';
  if(narratorVoice===characterVoice) return res.status(400).json({error:'Pilih suara berbeda untuk Narator dan Karakter.'});
  var turns=Array.isArray(body.turns)?body.turns:[];
  turns=turns.map(function(t){return {speaker:t&&t.speaker==='Karakter'?'Karakter':'Narator',text:String(t&&t.text||'').trim(),style:String(t&&t.style||'').slice(0,120)};}).filter(function(t){return t.text;});
  if(!turns.length) return res.status(400).json({error:'Naskah belum berisi dialog.'});
  if(turns.length>80) return res.status(400).json({error:'Maksimal 80 giliran dialog per proses. Bagi naskah menjadi beberapa bagian.'});
  var total=turns.reduce(function(n,t){return n+t.text.length;},0);
  if(total>7000) return res.status(413).json({error:'Naskah terlalu panjang ('+total+' karakter). Maksimal 7.000 karakter per proses. Proses per bab atau potongan.'});
  if(!turns.some(function(t){return t.speaker==='Narator';})||!turns.some(function(t){return t.speaker==='Karakter';})) return res.status(400).json({error:'Naskah harus memiliki minimal satu dialog Narator dan satu dialog Karakter.'});
  var parts=turns.map(function(t){return {text:t.text,speechMetadata:{speaker:t.speaker,style:t.style||undefined}};});
  var payload={contents:[{role:'user',parts:parts}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{multiSpeakerVoiceConfig:{speakerVoiceConfigs:[
    {speaker:'Narator',voiceConfig:{prebuiltVoiceConfig:{voiceName:narratorVoice}}},
    {speaker:'Karakter',voiceConfig:{prebuiltVoiceConfig:{voiceName:characterVoice}}}
  ]}}}};
  var models=['gemini-2.5-flash-preview-tts','gemini-2.5-pro-preview-tts'];
  var lastErr='';
  for(var i=0;i<models.length;i++){
    try{
      var controller=new AbortController();var timer=setTimeout(function(){try{controller.abort();}catch(e){}},55000);
      var rr;
      try{rr=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+models[i]+':generateContent?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});}
      finally{clearTimeout(timer);}
      var jj=await rr.json().catch(function(){return {};});
      if(!rr.ok){lastErr=models[i]+' HTTP '+rr.status+': '+((jj&&jj.error&&jj.error.message)||'');continue;}
      var responseParts=jj&&jj.candidates&&jj.candidates[0]&&jj.candidates[0].content&&jj.candidates[0].content.parts||[];
      var audio='';var mime='audio/L16;rate=24000';
      for(var p=0;p<responseParts.length;p++){if(responseParts[p].inlineData&&responseParts[p].inlineData.data){audio=responseParts[p].inlineData.data;mime=responseParts[p].inlineData.mimeType||mime;break;}}
      if(!audio){lastErr=models[i]+' berhasil merespons tetapi tidak mengirim data audio.';continue;}
      return res.status(200).json({audioBase64:audio,mimeType:mime,model:models[i],narratorVoice:narratorVoice,characterVoice:characterVoice,turnCount:turns.length});
    }catch(e){lastErr=models[i]+': '+e.message;}
  }
  return res.status(502).json({error:'Gemini Multi Voice gagal menghasilkan audio. '+lastErr});
};

  
