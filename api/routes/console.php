<?php
use Illuminate\Support\Facades\Artisan;
use App\Models\User;
Artisan::command('studio:bootstrap {email}',function(){
 if(User::where('admin',true)->exists())return 1;
 $password=trim(fgets(STDIN));if(strlen($password)<20)return 1;
 $u=User::create(['name'=>'Studio Administrator','email'=>strtolower($this->argument('email')),'password'=>$password]);
 $u->admin=true;$u->save();$this->info('Administrator created');
});

Artisan::command('studio:route {model?} {--pause}',function(){
 $table=\Illuminate\Support\Facades\DB::table('settings');
 if($this->option('pause')){
  $table->where('name','verified_model')->delete();
  $this->info('External reviews paused.');
  return 0;
 }
 $model=$this->argument('model');
 if(!in_array($model,\App\Studio::settings()['providers']['Cindy']??[],true)){$this->error('Choose a listed Cindy route.');return 1;}
 $result=\App\Studio::review(['model'=>$model,'check'=>true]);
 if(($result['ok']??false)!==true||($result['answer']??null)!=='OK'||($result['model']??null)!==$model){
  $this->error('No verified provider response. No route was enabled.');return 1;
 }
 $table->updateOrInsert(['name'=>'verified_model'],['value'=>json_encode($model)]);
 $this->info('Cindy assignment reviews enabled for the verified model.');
});
