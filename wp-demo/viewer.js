// The key lives only in the link fragment. This directory has no production credentials or database.
const main=document.querySelector('main');
const loading=document.querySelector('#loading');
const status=document.querySelector('[role=status]');
const note=loading.querySelector('small');
const retry=document.querySelector('#retry');
const frame=document.getElementById('wp');
const controls=Array.from(document.querySelectorAll('[data-page]'));
retry.onclick=()=>location.reload();
window.addEventListener('hashchange',()=>location.reload());
function error(text,canRetry=true){
    loading.hidden=false;
    loading.classList.add('error');
    status.textContent=text;
    note.textContent=canRetry?'通信環境をご確認のうえ、最新版のChromeまたはEdgeでお試しください。':'共有されたURLを末尾までコピーして開いてください。';
    retry.hidden=!canRetry;
}
async function decrypt(encoded) {
    const keyBytes=Uint8Array.from(atob(encoded.replaceAll('-','+').replaceAll('_','/')+'='),s=>s.charCodeAt(0));
    const key=await crypto.subtle.importKey('raw',keyBytes,'AES-GCM',false,['decrypt']);
    const response=await fetch('./data.bin',{credentials:'omit',cache:'no-cache',referrerPolicy:'no-referrer'});
    if(!response.ok) throw Error('Package failed');
    const packet=new Uint8Array(await response.arrayBuffer());
    return crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(0,12)},key,packet.subarray(12));
}
async function start() {
    const encoded=new URLSearchParams(location.hash.slice(1)).get('k')?.trim();
    if(!/^[A-Za-z0-9_-]{43}$/.test(encoded||''))return error('体験版を開くには、専用の閲覧リンクが必要です。',false);
    if(!crypto.subtle || !('serviceWorker' in navigator)) return error('このブラウザでは体験版を起動できません。');
    status.textContent='確認用のデータを読み込んでいます。';
    let archive;
    try { archive=await decrypt(encoded); }
    catch(e){return e.name==='OperationError'?error('閲覧用リンクの鍵が一致しません。',false):error('確認用データを取得できませんでした。');}
    status.textContent='ブラウザ内に、確認専用のWordPressを起動しています。';
    note.textContent='初回は数十秒ほどかかります。このタブを開いたままお待ちください。';
    const api=await import('https://playground.wordpress.net/client/index.js');
    main.hidden=false;
    const wp=await api.startPlaygroundWeb({
        iframe:frame, remoteUrl:'https://playground.wordpress.net/remote.html',
        blueprint:{
            preferredVersions:{php:'8.3',wp:'7.2'},
            features:{networking:false},
            landingPage:'/wp-admin/',login:true,
            steps:[{step:'defineWpConfigConsts',consts:{
                WP_ENVIRONMENT_TYPE:'local',WP_HTTP_BLOCK_EXTERNAL:true,
                DISALLOW_FILE_EDIT:true,AUTOMATIC_UPDATER_DISABLED:true,WP_DEBUG_DISPLAY:false
            }}]
        }
    });
    status.textContent='テーマと管理画面を準備しています。';
    await api.unzip(wp,{zipFile:new File([archive],'demo.zip'),extractToPath:'/wordpress/wp-content'});
    archive=null;
    const setup=await wp.run({code:"<?php define('WP_DEMO_SETUP',true); require '/wordpress/wp-content/demo-setup.php';"});
    if (!setup.text.includes('demo-ready')) throw Error('Setup could not be verified');
    status.textContent='ダッシュボードを開いています。';
    const go=async path=>{
        controls.forEach(b=>b.disabled=true);
        try {await wp.goTo(path);}
        finally {controls.forEach(b=>b.disabled=false);}
    };
    for(const button of controls)button.onclick=()=>go(button.dataset.page);
    await go('/wp-admin/index.php');
    loading.hidden=true;
}
const timeout=setTimeout(()=>error('起動に時間がかかっています。もう少し待つか、再読み込みしてください。'),120000);
start().catch(e=>{console.warn('Preview startup failed', e.name);error('体験版を起動できませんでした。');}).finally(()=>clearTimeout(timeout));
