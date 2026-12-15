<?php
namespace App\Jobs;
use App\Models\Project;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
class PlanProject implements ShouldQueue {
 use Queueable;
 public int $tries=2;
 public function __construct(public string $id){}
 public function handle():void{
  \DB::transaction(function(){
   $p=Project::lockForUpdate()->findOrFail($this->id);
   if($p->stage==='planning')\App\Studio::work($p);
  });
 }
 public function failed(\Throwable $e):void{
  $p=Project::find($this->id);if($p&&$p->stage==='planning'){$p->stage='intake_error';$p->logEvent('Intake','Unable to parse source. Supply a plain-text brief.');$p->save();}
 }
}
