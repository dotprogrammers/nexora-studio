<?php
namespace App\Providers;
use Illuminate\Support\ServiceProvider;
class AppServiceProvider extends ServiceProvider {
 public function boot():void {
  if ($this->app->runningInConsole()) {
   \Illuminate\Support\Facades\Queue::looping(new \App\ReviewHeartbeat());
  }
  \Illuminate\Support\Facades\URL::forceScheme(request()->secure()?'https':'http');
 }
}
