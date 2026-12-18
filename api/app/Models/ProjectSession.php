<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class ProjectSession extends Model
{
    use HasUuids;

    protected $table = 'project_sessions';

    protected $guarded = [];

    protected $casts = [
        'messages' => 'array',
    ];

    public function project()
    {
        return $this->belongsTo(Project::class);
    }
}
