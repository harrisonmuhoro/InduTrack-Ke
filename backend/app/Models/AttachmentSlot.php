<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AttachmentSlot extends Model
{
    use HasFactory;

    protected $guarded = [];

    public function company()
    {
        return $this->belongsTo(Company::class);
    }

    public function applications()
    {
        return $this->hasMany(Application::class, 'slot_id');
    }

    public function acceptedApplications()
    {
        return $this->hasMany(Application::class, 'slot_id')->where('status', 'accepted');
    }
}
