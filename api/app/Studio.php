<?php
namespace App;
use App\Models\Project;
use Illuminate\Support\Facades\{Storage,DB,Crypt};
use Illuminate\Validation\ValidationException;
class Studio {
 private const REVIEW_SOCKET='/run/rulstudio-review.sock';
 public static function settings():array {
  $rows=DB::table('settings')->whereIn('name',['studio','verified_model',AdminControl::CINDY,AdminControl::AI])->pluck('value','name');
  $raw=$rows['studio']??null;
  $stored=is_string($raw)?json_decode($raw,true):null;
  $s=is_array($stored)?$stored:['intake'=>true,'max_mb'=>16,'providers'=>[]];
  $aiRaw=$rows[AdminControl::AI]??null;
  $present=false;
  $ai=AdminControl::aiCatalog($aiRaw===null?null:(string)$aiRaw,$present);
  $providers=[];$cindyModels=[];
  foreach($ai['providers'] as $provider){
   if(!$provider['enabled'])continue;
   $enabled=[];
   foreach($provider['models'] as $model){if($model['enabled'])$enabled[]=$model['id'];}
   $providers[$provider['id']]=$enabled;
   if($provider['kind']==='cindy')foreach($enabled as $id)$cindyModels[$id]=true;
  }
  $legacy=json_decode($rows['verified_model']??'null',true);
  $legacy=is_string($legacy)&&$legacy!==''?$legacy:null;
  $verified=null;
  if($present&&is_string($ai['default_model'])&&isset($cindyModels[$ai['default_model']]))$verified=$ai['default_model'];
  elseif($legacy!==null&&isset($cindyModels[$legacy]))$verified=$legacy;
  $s['providers']=$providers;
  $s['ai']=$ai;
  $s['verified_model']=$verified;
  $s['cindy_enabled']=AdminControl::enabled($rows[AdminControl::CINDY]??null);
  $s['allow_ai']=$s['cindy_enabled']&&$verified!==null&&isset($cindyModels[$verified]);
  return $s;
 }
 /** Enabled provider ids whose kind is cindy; the only routes that may receive reviews. */
 public static function cindyProviderIds(?array $settings=null):array {
  $s=$settings??self::settings();
  $ids=[];
  foreach($s['ai']['providers'] as $provider){
   if($provider['enabled']&&$provider['kind']==='cindy')$ids[]=$provider['id'];
  }
  return $ids;
 }
 /** Enabled model ids across enabled cindy-kind providers. */
 public static function cindyModels(?array $settings=null):array {
  $s=$settings??self::settings();
  $models=[];
  foreach($s['ai']['providers'] as $provider){
   if(!$provider['enabled']||$provider['kind']!=='cindy')continue;
   foreach($provider['models'] as $model){if($model['enabled'])$models[]=$model['id'];}
  }
  return array_values(array_unique($models));
 }
 private static function canSend(array $packet):bool {
  $s=self::settings();
  $model=$packet['model']??null;
  if(!$s['cindy_enabled']||!is_string($model)||!in_array($model,self::cindyModels($s),true))return false;
  // The operator's existing studio:route probe sends only a fixed OK challenge.
  if(($packet['check']??false)===true&&count($packet)===2&&app()->runningInConsole())return true;
  return $s['allow_ai']&&$s['verified_model']===$model&&!array_key_exists('check',$packet);
 }
 protected static function openReviewSocket() {
  return @stream_socket_client('unix://'.self::REVIEW_SOCKET,$error,$message,3);
 }
 public static function reviewAvailable():bool {
  // Only inspect local socket access. Never connect or issue a paid probe from a settings read.
  clearstatcache(true,self::REVIEW_SOCKET);
  return @filetype(self::REVIEW_SOCKET)==='socket'&&is_writable(self::REVIEW_SOCKET);
 }
 public static function review(array $packet):?array {
  if(!self::canSend($packet))return null;
  $socket=static::openReviewSocket();
  if(!$socket)return null;
  try{
   stream_set_timeout($socket,175);
   if(!self::canSend($packet))return null;
   fwrite($socket,json_encode($packet,JSON_THROW_ON_ERROR)."\n");
   $reply=fgets($socket,65536);
   if($reply===false)return null;
   $parsed=json_decode($reply,true);
   return is_array($parsed)?$parsed:null;
  }finally{fclose($socket);}
 }
 public static function note(string $text):string {
  if(preg_match('/(?:gh[pousr]_[\w-]{12,}|github_pat_|sk-[a-zA-Z0-9_-]{12,}|AKIA[A-Z0-9]{16}|BEGIN .*PRIVATE KEY|(?:password|passwd|secret|api[ _-]?key|authorization|access[ _-]?token)\s*[:=]\s*\S+|:\/\/[^\s\/]+:[^\s\/]+@)/i',$text))
   throw ValidationException::withMessages(['brief'=>'Possible credentials detected. Remove them and use the encrypted project vault.']);
  return $text;
 }
 public static function work(Project $p):void {
  $start=hrtime(true); $m=$p->meta;
  $text=$p->brief;
  $fs=Storage::disk('local');
  $source=$m['source']??null;
  if($source){
   $bytes=Crypt::decryptString($fs->get($p->path('input/source.enc')));
   if(in_array($source,['txt','md','json','csv'])){
    $text.="\n".mb_scrub(substr($bytes,0,60000),'UTF-8');
   } elseif($source==='docx' && class_exists(\ZipArchive::class)){
    $tmp=tempnam(sys_get_temp_dir(),'rul');try{file_put_contents($tmp,$bytes);$z=new \ZipArchive;
     if($z->open($tmp)===true){$xml=$z->getFromName('word/document.xml',300000);$z->close();if($xml)$text.="\n".strip_tags(str_replace('</w:p>',"\n",$xml));}
    } finally {unlink($tmp);}
   } elseif($source==='pdf' && is_executable(env('STUDIO_PYTHON','/usr/bin/python3'))){
    $proc=new \Symfony\Component\Process\Process([env('STUDIO_PYTHON','/usr/bin/python3'),base_path('../infra/extract.py')]);$proc->setInput($bytes);$proc->setTimeout(12);
    try{if($proc->run()===0)$text.="\n".mb_substr($proc->getOutput(),0,60000);}catch(\Throwable){}
   }
  }
  if(trim($text)==='' || ($source && trim($text)===trim($p->brief) && !in_array($source,['md','txt','json','csv']))){
   $m['requires_review']=empty($m['feedback']);
  }
  try{self::note($text);}catch(ValidationException){
   $p->stage='sensitive_hold';$p->logEvent('Guardial','Possible credentials in source. Processing stopped. Submit a redacted copy in a new project.');$p->save();return;
  }
  $plan=['Software Architect'=>'Map requirements, constraints and affected interfaces'];
  foreach(['UI/UX'=> '/design|figma|interface|screen|mobile|website|frontend/i','Frontend'=>'/react|website|frontend|dashboard|portal|web app/i','Backend'=>'/api|backend|server|service|full.?stack/i','Mobile App Development'=>'/android|ios\b|mobile|flutter/i','Database Management'=>'/database|sql|schema|migration/i','DevOps'=>'/deploy|infrastructure|terraform|pipeline/i'] as $name=>$rx)
   if(preg_match($rx,$text.' '.$p->name.' '.($source==='fig'?'figma':'')))$plan[$name]='Implement and document the agreed changes';
  if(count($plan)===1||preg_match('/desktop|bug|library|sdk|firmware|cli\b|windows|linux/i',$text))$plan['Software Engineer']='Implement the change and supply regression evidence';
  if(isset($m['blueprint'])){
   $plan=\App\Engineering\ProjectDesign::assignments($m['blueprint'])+$plan;
   $fs->put($p->path('memory/service-design-'.$m['revision'].'.enc'),Crypt::encryptString(json_encode($m['blueprint'],JSON_THROW_ON_ERROR)));
  }
  $plan=ExtensionPack::plan($plan,$text.' '.$p->name);
  $plan+=['Cyber Security'=>'Review access and data handling','Security & Compliance'=>'Map obligations and evidence gaps','SQA'=>'Verify acceptance criteria independently','Report & Documentation'=>'Collect verified outputs and handover notes'];
  $m['tasks']=array_map(fn($n,$why)=>['name'=>$n,'detail'=>$why,'status'=>'planned'],array_keys($plan),array_values($plan));
  $m['tasks']=ProjectPack::assign($p,$m['tasks'],$selection);
  $m['skill_selection']=$selection;
  $m['source_chars']=mb_strlen($text);$m['requires_review']=$m['requires_review']??false;
  $fs->put($p->path('memory/brief.enc'),Crypt::encryptString($text));$fs->put($p->path('tasks/plan.json'),json_encode($m['tasks'],JSON_PRETTY_PRINT));
  $p->meta=$m;$p->stage='scope_review';$p->duration_ms+=max(1,(int)((hrtime(true)-$start)/1e6));
  if(isset($m['blueprint']))$p->logEvent('Software Architect',count($m['blueprint']['spec']['services']).' services in '.count($m['blueprint']['waves']).' build waves. Review the proposed checks before generating starter files.');
  $p->logEvent('Skill Creator',count($selection['skills']).' reviewed skills selected for this workspace. '.count($selection['added']).' added and '.count($selection['removed']).' retired for revision '.$m['revision'].'.');
  $p->logEvent('Connector',count($plan).' assignments drafted. Review scope before dispatch.');
  if($m['requires_review'])$p->logEvent('Intake','The attached file was stored but not parsed. Add a text description through feedback before approval.');
  $p->save();
 }
}
