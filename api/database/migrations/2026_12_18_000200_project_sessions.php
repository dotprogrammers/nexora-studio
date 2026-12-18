<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_sessions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('project_id')->constrained('projects')->cascadeOnDelete();
            $t->string('title');
            $t->string('model');
            // JSON text in a portable column: SQLite in tests, PostgreSQL in production.
            $t->text('messages')->nullable();
            $t->timestamps();
            $t->index(['project_id', 'updated_at']);
        });

        // Legacy provider labels from before admin-managed AI providers: adopt the default cindy id.
        DB::table('users')->where('provider', 'Cindy')->update(['provider' => 'cindy']);
        DB::table('projects')->where('provider', 'Cindy')->update(['provider' => 'cindy']);
    }

    public function down(): void
    {
        Schema::dropIfExists('project_sessions');
    }
};
