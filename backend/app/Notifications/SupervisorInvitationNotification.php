<?php

namespace App\Notifications;

use App\Models\CompanySupervisorInvitation;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class SupervisorInvitationNotification extends Notification
{
    use Queueable;

    public function __construct(
        public readonly CompanySupervisorInvitation $invitation,
        private readonly string $plainToken
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $frontendUrl = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:5173')), '/');
        $acceptUrl = $frontendUrl . '/supervisor/accept-invitation?token=' . urlencode($this->plainToken);
        $companyName = $this->invitation->company?->name ?? 'your host company';

        return (new MailMessage)
            ->subject("You're invited as an Industry Supervisor at {$companyName}")
            ->greeting("Hello {$this->invitation->name},")
            ->line("You have been invited to join InduTrack KE as an Industry Supervisor for {$companyName}.")
            ->action('Accept Invitation & Set Password', $acceptUrl)
            ->line("This invitation expires on {$this->invitation->expires_at->toDayDateTimeString()}.")
            ->line('If you did not expect this invitation, you can safely ignore this email.');
    }
}
