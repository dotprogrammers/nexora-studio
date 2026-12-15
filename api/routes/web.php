<?php
use App\Http\Controllers\StudioController as S;
use Illuminate\Support\Facades\Route;
Route::prefix('api')->group(function(){
 Route::get('health',fn()=>['status'=>DB::selectOne('select 1 as ok')->ok?'ok':'error']);
 Route::get('openapi.json',fn()=>response()->file(base_path('openapi.json'),['Content-Type'=>'application/json']));
 Route::get('session',[S::class,'session']);
 Route::post('login',[S::class,'login'])->middleware('throttle:8,1');
 Route::post('logout',[S::class,'logout']);
 Route::middleware(['auth','throttle:120,1'])->group(function(){
  Route::patch('profile',[S::class,'profile']);
  Route::get('projects',[S::class,'index']);
  Route::post('projects',[S::class,'create'])->middleware('throttle:12,1');
  Route::post('projects/{project}/decision',[S::class,'decision']);
  Route::post('projects/{project}/feedback',[S::class,'feedback']);
  Route::post('projects/{project}/vault',[S::class,'vault']);
  Route::get('projects/{project}/exports/{file}',[S::class,'download'])->where('file','[a-z.-]+');
  Route::get('admin',[S::class,'admin']);
  Route::post('admin/users',[S::class,'invite']);
  Route::patch('admin/users/{user}',[S::class,'access']);
  Route::patch('admin/settings',[S::class,'settings']);
 });
});
