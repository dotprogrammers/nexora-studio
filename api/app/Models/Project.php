<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
class Project extends Model {
 use HasUuids;
 protected $guarded=[];
 protected $casts=['brief'=>'encrypted','tokens'=>'integer','duration_ms'=>'integer'];
 public function getMetaAttribute($data): array {
  $meta=json_decode($data,true,flags:JSON_THROW_ON_ERROR);
  return isset($meta['sealed']) ? json_decode(\Illuminate\Support\Facades\Crypt::decryptString($meta['sealed']),true,flags:JSON_THROW_ON_ERROR) : $meta;
 }
 public function setMetaAttribute(array $data):void {
  $this->attributes['meta']=json_encode(['sealed'=>\Illuminate\Support\Facades\Crypt::encryptString(json_encode($data,JSON_THROW_ON_ERROR))],JSON_THROW_ON_ERROR);
 }
 public function path(string $part=''): string {return "projects/{$this->id}/".$part;}
 public function logEvent(string $actor,string $message,array $extra=[]):void {
  $m=$this->meta;
  $m['events'][]=['actor'=>$actor,'message'=>$message,'created_at'=>now()->toIso8601String()]+$extra;
  $this->meta=$m;
 }
}
