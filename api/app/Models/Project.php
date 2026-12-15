<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
class Project extends Model {
 use HasUuids;
 protected $guarded=[];
 protected $casts=['meta'=>'array','brief'=>'encrypted','tokens'=>'integer','duration_ms'=>'integer'];
 public function path(string $part=''): string {return "projects/{$this->id}/".$part;}
 public function logEvent(string $actor,string $message,array $extra=[]):void {
  $m=$this->meta;
  $m['events'][]=['actor'=>$actor,'message'=>$message,'created_at'=>now()->toIso8601String()]+$extra;
  $this->meta=$m;
 }
}
