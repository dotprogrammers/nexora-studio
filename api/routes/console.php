<?php
use Illuminate\Support\Facades\Artisan;
use App\Models\User;
Artisan::command('studio:bootstrap {email}',function(){
 if(User::where('admin',true)->exists())return 1;
 $password=trim(fgets(STDIN));if(strlen($password)<20)return 1;
 $u=User::create(['name'=>'Studio Administrator','email'=>strtolower($this->argument('email')),'password'=>$password]);
 $u->admin=true;$u->save();$this->info('Administrator created');
});
