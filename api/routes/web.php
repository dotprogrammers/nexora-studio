<?php
use App\Http\Controllers\StudioController as S;
use App\Http\Controllers\ControlController;
use App\Http\Controllers\StarterController;
use Illuminate\Support\Facades\Route;
Route::prefix('api')->group(function(){
 Route::get('health',fn()=>['status'=>DB::selectOne('select 1 as ok')->ok?'ok':'error']);
 Route::get('openapi.json',fn()=>response()->file(base_path('openapi.json'),['Content-Type'=>'application/json']));
 Route::get('session',[S::class,'session']);
 Route::get('site',[ControlController::class,'site']);
 Route::post('login',[S::class,'login'])->middleware('throttle:8,1,signin-');
 Route::post('logout',[S::class,'logout']);
 Route::middleware(['auth','throttle:120,1'])->group(function(){
  Route::patch('profile',[S::class,'profile']);
  Route::get('projects',[S::class,'index']);
  Route::post('projects',[S::class,'create'])->middleware('throttle:12,1,intake-');
  Route::post('projects/{project}/decision',[S::class,'decision']);
  Route::post('projects/{project}/feedback',[S::class,'feedback']);
  Route::post('projects/{project}/starter',[StarterController::class,'request'])->middleware('throttle:6,1,starter-');
  Route::get('projects/{project}/starter',[StarterController::class,'download']);
  Route::post('projects/{project}/vault',[S::class,'vault']);
  Route::post('projects/{project}/review',[S::class,'review'])->middleware('throttle:3,1,review-');
  Route::post('projects/{project}/video',[S::class,'video'])->middleware('throttle:4,1,video-');
  Route::get('projects/{project}/exports/{file}',[S::class,'download'])->where('file','[a-z0-9.-]+');
  Route::get('admin',[S::class,'admin']);
  Route::post('admin/users',[S::class,'invite']);
  Route::patch('admin/users/{user}',[S::class,'access']);
  Route::patch('admin/settings',[S::class,'settings']);
  Route::get('admin/control',[ControlController::class,'show']);
  Route::patch('admin/control',[ControlController::class,'update']);
  Route::get('admin/control/audit',[ControlController::class,'audit']);
 });
});
