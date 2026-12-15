<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::table('users',function(Blueprint $t){
   $t->boolean('admin')->default(false); $t->boolean('enabled')->default(true); $t->string('provider')->default('Local'); $t->string('model')->default('Workflow planner'); $t->string('title')->nullable();
  });
  Schema::create('projects',function(Blueprint $t){
   $t->uuid('id')->primary(); $t->foreignId('user_id')->constrained(); $t->string('name'); $t->text('brief'); $t->string('stage'); $t->string('provider'); $t->string('model'); $t->json('meta'); $t->unsignedBigInteger('tokens')->nullable(); $t->unsignedBigInteger('duration_ms')->default(0); $t->timestamps();
  });
  Schema::create('vault',function(Blueprint $t){
   $t->id(); $t->foreignUuid('project_id')->constrained(); $t->string('label'); $t->text('sealed'); $t->timestamps(); $t->unique(['project_id','label']);
  });
  Schema::create('settings',function(Blueprint $t){$t->string('name')->primary();$t->json('value');});
 }
 public function down(): void {
  Schema::dropIfExists('vault'); Schema::dropIfExists('projects'); Schema::dropIfExists('settings');
  Schema::table('users',fn($t)=>$t->dropColumn(['admin','enabled','provider','model','title']));
 }
};
