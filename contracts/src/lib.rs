use anchor_lang::prelude::*;

declare_id!("FKHkdSotzUtKJEprh6C8AwAWttqW3EmWewZkRhHA6JVF");

pub const MAX_FEE_BPS: u16 = 1000; // 10%
pub const MAX_REFERRAL_SHARE_BPS: u16 = 5000; // 50%
pub const BPS_DENOMINATOR: u64 = 10_000;
pub const MARKET_DURATION_SECONDS: i64 = 13 * 60; // 13 minutes
pub const LOCK_BEFORE_END_SECONDS: i64 = 30; // 30 seconds before market end

#[program]
pub mod thirteen_prediction_markets {
    use super::*;

    /// Initialize the global configuration
    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        fee_bps: u16,
        referral_share_bps: u16,
        min_bet_lamports: u64,
        max_staleness_seconds: u64,
        secondary_revenue_receiver: Pubkey,
    ) -> Result<()> {
        require!(fee_bps <= MAX_FEE_BPS, ErrorCode::FeeTooHigh);
        require!(referral_share_bps <= MAX_REFERRAL_SHARE_BPS, ErrorCode::ReferralShareTooHigh);
        require!(min_bet_lamports > 0, ErrorCode::InvalidMinBet);
        require!(max_staleness_seconds > 0, ErrorCode::InvalidStaleness);

        let config = &mut ctx.accounts.config;
        config.authority = ctx.accounts.authority.key();
        config.fee_bps = fee_bps;
        config.referral_share_bps = referral_share_bps;
        config.min_bet_lamports = min_bet_lamports;
        config.max_staleness_seconds = max_staleness_seconds;
        config.paused = false;
        config.bump = ctx.bumps.config; // Store actual bump from derivation
        config.treasury_bump = ctx.bumps.treasury_vault; // Store actual bump from derivation
        config.secondary_revenue_receiver = secondary_revenue_receiver;

        emit!(ConfigInitialized {
            authority: config.authority,
            fee_bps,
            referral_share_bps,
            min_bet_lamports,
            secondary_revenue_receiver,
        });

        Ok(())
    }

    /// Register a keeper
    pub fn register_keeper(ctx: Context<RegisterKeeper>) -> Result<()> {
        let config = &ctx.accounts.config;
        require!(!config.paused, ErrorCode::PlatformPaused);

        let keeper_authority = &mut ctx.accounts.keeper_authority;
        keeper_authority.keeper = ctx.accounts.keeper.key();
        keeper_authority.bump = ctx.bumps.keeper_authority; // Store actual bump from derivation

        emit!(KeeperRegistered {
            keeper: ctx.accounts.keeper.key(),
        });

        Ok(())
    }

    /// Create a new prediction market
    pub fn create_market(
        ctx: Context<CreateMarket>,
        asset_id: [u8; 32],
        start_ts: i64,
        start_price: i64,
        price_expo: i32,
    ) -> Result<()> {
        let config = &ctx.accounts.config;
        require!(!config.paused, ErrorCode::PlatformPaused);
        require!(start_price > 0, ErrorCode::InvalidPrice);

        let clock = Clock::get()?;
        let end_ts = start_ts + MARKET_DURATION_SECONDS;
        let lock_ts = end_ts - LOCK_BEFORE_END_SECONDS;

        let market = &mut ctx.accounts.market;
        market.asset_id = asset_id;
        market.is_meme_token = false; // Defaulting to false for Pyth feeds
        market.start_ts = start_ts;
        market.end_ts = end_ts;
        market.lock_ts = lock_ts;
        market.start_price = start_price;
        market.price_expo = price_expo;
        market.end_price = 0;
        market.total_up_lamports = 0;
        market.total_down_lamports = 0;
        market.total_up_bettors = 0;
        market.total_down_bettors = 0;
        market.state = MarketState::Open;
        market.outcome = MarketOutcome::Pending;
        market.keeper = ctx.accounts.keeper.key();
        market.vault_bump = 0; // Auto-handled by Anchor
        market.bump = 0; // Auto-handled by Anchor
        market.reason = None;

        emit!(MarketCreated {
            asset_id,
            is_meme_token: false,
            start_ts,
            end_ts,
            lock_ts,
            start_price,
            price_expo,
        });

        Ok(())
    }

    /// Place a bet on a market
    pub fn place_bet(
        ctx: Context<PlaceBet>,
        side: Side,
        gross_lamports: u64,
        referrer: Option<Pubkey>,
    ) -> Result<()> {
        let config = &ctx.accounts.config;
        let market_key = ctx.accounts.market.key();
        let market = &mut ctx.accounts.market;

        require!(!config.paused, ErrorCode::PlatformPaused);
        require!(market.state == MarketState::Open, ErrorCode::MarketNotOpen);
        require!(gross_lamports >= config.min_bet_lamports, ErrorCode::BetTooSmall);

        let clock = Clock::get()?;
        require!(clock.unix_timestamp < market.lock_ts, ErrorCode::BettingClosed);

        // Calculate fees
        let fee = (gross_lamports * config.fee_bps as u64) / BPS_DENOMINATOR;
        let net_lamports = gross_lamports - fee;

        // Calculate referral cut if referrer provided
        let referral_cut = if referrer.is_some() {
            (fee * config.referral_share_bps as u64) / BPS_DENOMINATOR
        } else {
            0
        };

        // Check if user already has a position
        let position = &mut ctx.accounts.position;
        if position.user != Pubkey::default() {
            // User already has a position, can only bet on same side
            require!(position.side == side, ErrorCode::CannotChangeSide);

            position.gross_lamports += gross_lamports;
            position.net_lamports += net_lamports;
            position.fee_paid += fee;
            position.referral_earned += referral_cut;
        } else {
            // New position
            position.user = ctx.accounts.user.key();
            position.market = market_key;
            position.side = side;
            position.gross_lamports = gross_lamports;
            position.net_lamports = net_lamports;
            position.fee_paid = fee;
            position.referral_earned = referral_cut;
            position.referrer = referrer;
            position.claimed = false;
            position.bump = 0; // Auto-handled by Anchor

            // Increment bettor count
            match side {
                Side::Up => market.total_up_bettors += 1,
                Side::Down => market.total_down_bettors += 1,
            }
        }

        // Update market totals
        match side {
            Side::Up => market.total_up_lamports += net_lamports,
            Side::Down => market.total_down_lamports += net_lamports,
        }

        // Transfer SOL from user to market vault
        let cpi_context = CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::Transfer {
                from: ctx.accounts.user.to_account_info(),
                to: ctx.accounts.market_vault.to_account_info(),
            },
        );
        anchor_lang::system_program::transfer(cpi_context, gross_lamports)?;

        // Transfer fees with revenue sharing
        if fee > 0 {
            let platform_fee = fee - referral_cut;
            if platform_fee > 0 {
                // Calculate revenue sharing: 10% to secondary receiver, 90% to treasury
                let secondary_share = (platform_fee * 10) / 100; // 10% to secondary receiver
                let treasury_share = platform_fee - secondary_share; // 90% to treasury

                // Transfer 10% to secondary revenue receiver
                if secondary_share > 0 {
                    let cpi_context = CpiContext::new(
                        ctx.accounts.system_program.to_account_info(),
                        anchor_lang::system_program::Transfer {
                            from: ctx.accounts.user.to_account_info(),
                            to: ctx.accounts.secondary_revenue_receiver.to_account_info(),
                        },
                    );
                    anchor_lang::system_program::transfer(cpi_context, secondary_share)?;
                }

                // Transfer 90% to treasury
                if treasury_share > 0 {
                    let cpi_context = CpiContext::new(
                        ctx.accounts.system_program.to_account_info(),
                        anchor_lang::system_program::Transfer {
                            from: ctx.accounts.user.to_account_info(),
                            to: ctx.accounts.treasury_vault.to_account_info(),
                        },
                    );
                    anchor_lang::system_program::transfer(cpi_context, treasury_share)?;
                }
            }
        }

        emit!(BetPlaced {
            user: ctx.accounts.user.key(),
            side,
            gross_lamports,
            net_lamports,
            fee,
            referrer,
            referral_cut,
        });

        Ok(())
    }

    /// Resolve a market with provided end price
    pub fn resolve_market(
        ctx: Context<ResolveMarket>,
        end_price: i64,
    ) -> Result<()> {
        let config = &ctx.accounts.config;
        let market = &mut ctx.accounts.market;

        require!(!config.paused, ErrorCode::PlatformPaused);
        require!(market.state == MarketState::Open, ErrorCode::MarketNotResolvable);

        let clock = Clock::get()?;
        require!(clock.unix_timestamp >= market.end_ts, ErrorCode::MarketNotEnded);
        require!(end_price > 0, ErrorCode::InvalidPrice);

        market.end_price = end_price;
        market.state = MarketState::Resolved;

        // Check for one-sided market (no opposing bets)
        if market.total_up_lamports == 0 || market.total_down_lamports == 0 {
            // Only one side has bets - admin claims all
            market.outcome = MarketOutcome::AdminClaim;
        } else {
            // Calculate percentage change with proper scaling
            // Convert to same scale for comparison (handling price_expo)
            let start_price_scaled = market.start_price;
            let end_price_scaled = end_price;

            // Calculate percentage change: ((end - start) / start) * 100
            // Use 10000 basis points to avoid floating point (0.25% = 25 basis points)
            let price_change_bps = ((end_price_scaled - start_price_scaled) * 10000) / start_price_scaled;
            let threshold_bps = 25; // 0.25% = 25 basis points

            if price_change_bps > threshold_bps {
                // Price increased by more than 0.25% - UP wins
                market.outcome = MarketOutcome::Up;
            } else if price_change_bps < -threshold_bps {
                // Price decreased by more than 0.25% - DOWN wins
                market.outcome = MarketOutcome::Down;
            } else {
                // Price changed by ≤0.25% in either direction - tie, cancel market
                market.outcome = MarketOutcome::Cancelled;
                market.reason = Some(CancelReason::PriceUnchanged);
            }
        }

        emit!(MarketResolved {
            outcome: market.outcome,
            start_price: market.start_price,
            end_price,
            total_up: market.total_up_lamports,
            total_down: market.total_down_lamports,
        });

        Ok(())
    }

    /// Claim winnings from a resolved market
    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        let market = &ctx.accounts.market;
        let position = &mut ctx.accounts.position;

        require!(market.state == MarketState::Resolved || market.outcome == MarketOutcome::Cancelled || market.outcome == MarketOutcome::AdminClaim, ErrorCode::MarketNotClaimable);
        require!(!position.claimed, ErrorCode::AlreadyClaimed);
        // Allow claiming even with 0 payout for AdminClaim outcomes (to mark position as claimed)
        if market.outcome != MarketOutcome::AdminClaim {
            require!(position.net_lamports > 0, ErrorCode::NothingToClaim);
        }

        let mut payout = 0u64;
        let mut is_refund = false;

        match market.outcome {
            MarketOutcome::Cancelled => {
                // Refund the net bet amount
                payout = position.net_lamports;
                is_refund = true;
            },
            MarketOutcome::AdminClaim => {
                // Admin claims all - users get nothing
                payout = 0;
            },
            MarketOutcome::Up | MarketOutcome::Down => {
                // Check if user is on winning side
                if (market.outcome == MarketOutcome::Up && position.side == Side::Up) ||
                   (market.outcome == MarketOutcome::Down && position.side == Side::Down) {

                    let winning_pool = match market.outcome {
                        MarketOutcome::Up => market.total_up_lamports,
                        MarketOutcome::Down => market.total_down_lamports,
                        _ => unreachable!(),
                    };

                    let total_pool = market.total_up_lamports + market.total_down_lamports;

                    if winning_pool > 0 && total_pool > 0 {
                        // Pari-mutuel calculation: (user_bet * total_pool) / winning_pool
                        payout = (position.net_lamports * total_pool) / winning_pool;
                    }
                }
            },
            MarketOutcome::Pending => {
                return Err(ErrorCode::MarketNotClaimable.into());
            }
        }

        // Always mark position as claimed
        position.claimed = true;

        if payout > 0 {
            // Transfer payout from market vault to user
            let start_ts_bytes = market.start_ts.to_le_bytes();
            let seeds = &[
                b"market",
                market.asset_id.as_ref(),
                start_ts_bytes.as_ref(),
                &[market.bump],
            ];
            let _signer = &[&seeds[..]];

            **ctx.accounts.market_vault.to_account_info().try_borrow_mut_lamports()? -= payout;
            **ctx.accounts.user.to_account_info().try_borrow_mut_lamports()? += payout;
        }

        // Always emit event, even for 0 payouts
        emit!(ClaimPaid {
            user: position.user,
            amount: payout,
            is_refund,
            side: position.side,
        });

        Ok(())
    }

    /// Admin claims all funds from one-sided markets
    pub fn admin_claim(ctx: Context<AdminClaim>) -> Result<()> {
        let market = &ctx.accounts.market;
        let config = &ctx.accounts.config;

        require!(market.state == MarketState::Resolved, ErrorCode::MarketNotClaimable);
        require!(market.outcome == MarketOutcome::AdminClaim, ErrorCode::NotAdminClaimMarket);
        require!(ctx.accounts.authority.key() == config.authority, ErrorCode::UnauthorizedClaim);

        let total_pool = market.total_up_lamports + market.total_down_lamports;
        require!(total_pool > 0, ErrorCode::NothingToClaim);

        // Transfer all funds from market vault to treasury
        let market_vault_balance = ctx.accounts.market_vault.to_account_info().lamports();

        **ctx.accounts.market_vault.to_account_info().try_borrow_mut_lamports()? = 0;
        **ctx.accounts.treasury_vault.to_account_info().try_borrow_mut_lamports()? += market_vault_balance;

        emit!(AdminClaimPaid {
            market: market.key(),
            amount: market_vault_balance,
            total_pool,
        });

        Ok(())
    }

    /// Cancel a market manually
    pub fn cancel_market(ctx: Context<CancelMarket>, reason: CancelReason) -> Result<()> {
        let market = &mut ctx.accounts.market;

        require!(market.state == MarketState::Open, ErrorCode::MarketNotCancellable);
        require!(market.keeper == ctx.accounts.keeper.key(), ErrorCode::KeeperNotActive);

        market.state = MarketState::Cancelled;
        market.outcome = MarketOutcome::Cancelled;
        market.reason = Some(reason);

        emit!(MarketCancelled {
            reason,
        });

        Ok(())
    }

    /// Update global configuration (admin only)
    pub fn update_config(
        ctx: Context<UpdateConfig>,
        fee_bps: Option<u16>,
        referral_share_bps: Option<u16>,
        min_bet_lamports: Option<u64>,
        max_staleness_seconds: Option<u64>,
        paused: Option<bool>,
    ) -> Result<()> {
        let config = &mut ctx.accounts.config;

        if let Some(fee) = fee_bps {
            require!(fee <= MAX_FEE_BPS, ErrorCode::FeeTooHigh);
            config.fee_bps = fee;
        }

        if let Some(share) = referral_share_bps {
            require!(share <= MAX_REFERRAL_SHARE_BPS, ErrorCode::ReferralShareTooHigh);
            config.referral_share_bps = share;
        }

        if let Some(min_bet) = min_bet_lamports {
            require!(min_bet > 0, ErrorCode::InvalidMinBet);
            config.min_bet_lamports = min_bet;
        }

        if let Some(staleness) = max_staleness_seconds {
            require!(staleness > 0, ErrorCode::InvalidStaleness);
            config.max_staleness_seconds = staleness;
        }

        if let Some(pause) = paused {
            config.paused = pause;
        }

        emit!(ConfigUpdated {
            fee_bps: config.fee_bps,
            referral_share_bps: config.referral_share_bps,
            min_bet_lamports: config.min_bet_lamports,
            max_staleness_seconds: config.max_staleness_seconds,
            paused: config.paused,
        });

        Ok(())
    }
}

// ACCOUNT CONTEXTS

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(
        init,
        seeds = [b"config"],
        bump,
        payer = authority,
        space = 8 + GlobalConfig::INIT_SPACE
    )]
    pub config: Account<'info, GlobalConfig>,

    #[account(
        init,
        seeds = [b"treasury"],
        bump,
        payer = authority,
        space = 0
    )]
    /// CHECK: Treasury vault PDA
    pub treasury_vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RegisterKeeper<'info> {
    #[account(
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, GlobalConfig>,

    #[account(
        init,
        seeds = [b"keeper", keeper.key().as_ref()],
        bump,
        payer = authority,
        space = 8 + KeeperAuthority::INIT_SPACE
    )]
    pub keeper_authority: Account<'info, KeeperAuthority>,

    /// CHECK: Keeper public key
    pub keeper: UncheckedAccount<'info>,

    #[account(
        mut,
        constraint = authority.key() == config.authority
    )]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(asset_id: [u8; 32], start_ts: i64)]
pub struct CreateMarket<'info> {
    #[account(
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, GlobalConfig>,

    #[account(
        seeds = [b"keeper", keeper.key().as_ref()],
        bump = keeper_authority.bump,
    )]
    pub keeper_authority: Account<'info, KeeperAuthority>,

    #[account(
        init,
        seeds = [b"market", asset_id.as_ref(), start_ts.to_le_bytes().as_ref()],
        bump,
        payer = keeper,
        space = 8 + Market::INIT_SPACE
    )]
    pub market: Account<'info, Market>,

    #[account(
        init,
        seeds = [b"market_vault", market.key().as_ref()],
        bump,
        payer = keeper,
        space = 0
    )]
    /// CHECK: Market vault PDA
    pub market_vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub keeper: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PlaceBet<'info> {
    #[account(
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, GlobalConfig>,

    #[account(mut)]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        seeds = [b"market_vault", market.key().as_ref()],
        bump = market.vault_bump,
    )]
    /// CHECK: Market vault PDA
    pub market_vault: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [b"treasury"],
        bump = config.treasury_bump,
    )]
    /// CHECK: Treasury vault PDA
    pub treasury_vault: UncheckedAccount<'info>,

    #[account(
        init_if_needed,
        seeds = [b"position", market.key().as_ref(), user.key().as_ref()],
        bump,
        payer = user,
        space = 8 + Position::INIT_SPACE
    )]
    pub position: Account<'info, Position>,

    #[account(
        mut,
        constraint = secondary_revenue_receiver.key() == config.secondary_revenue_receiver
    )]
    /// CHECK: Secondary revenue receiver account
    pub secondary_revenue_receiver: UncheckedAccount<'info>,

    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ResolveMarket<'info> {
    #[account(
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, GlobalConfig>,

    #[account(mut)]
    pub market: Account<'info, Market>,

    #[account(
        seeds = [b"keeper", keeper.key().as_ref()],
        bump = keeper_authority.bump,
    )]
    pub keeper_authority: Account<'info, KeeperAuthority>,

    pub keeper: Signer<'info>,
}

#[derive(Accounts)]
pub struct AdminClaim<'info> {
    #[account(
        seeds = [b"config"],
        bump = config.bump,
    )]
    pub config: Account<'info, GlobalConfig>,

    #[account(mut)]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        seeds = [b"market_vault", market.key().as_ref()],
        bump = market.vault_bump,
    )]
    /// CHECK: Market vault PDA
    pub market_vault: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [b"treasury"],
        bump = config.treasury_bump,
    )]
    /// CHECK: Treasury vault PDA
    pub treasury_vault: UncheckedAccount<'info>,

    #[account(
        mut,
        constraint = authority.key() == config.authority
    )]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(
        constraint = market.state == MarketState::Resolved || market.outcome == MarketOutcome::Cancelled || market.outcome == MarketOutcome::AdminClaim
    )]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        seeds = [b"market_vault", market.key().as_ref()],
        bump = market.vault_bump,
    )]
    /// CHECK: Market vault PDA
    pub market_vault: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [b"position", market.key().as_ref(), user.key().as_ref()],
        bump = position.bump,
        constraint = position.user == user.key()
    )]
    pub position: Account<'info, Position>,

    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CancelMarket<'info> {
    #[account(
        seeds = [b"keeper", keeper.key().as_ref()],
        bump = keeper_authority.bump,
    )]
    pub keeper_authority: Account<'info, KeeperAuthority>,

    #[account(
        mut,
        constraint = market.keeper == keeper.key()
    )]
    pub market: Account<'info, Market>,

    pub keeper: Signer<'info>,
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    #[account(
        mut,
        seeds = [b"config"],
        bump = config.bump,
        constraint = config.authority == authority.key()
    )]
    pub config: Account<'info, GlobalConfig>,

    pub authority: Signer<'info>,
}

// ACCOUNT STRUCTS

#[account]
#[derive(InitSpace)]
pub struct GlobalConfig {
    pub authority: Pubkey,
    pub fee_bps: u16,
    pub referral_share_bps: u16,
    pub min_bet_lamports: u64,
    pub max_staleness_seconds: u64,
    pub paused: bool,
    pub bump: u8,
    pub treasury_bump: u8,
    pub secondary_revenue_receiver: Pubkey, // Receives 10% of platform fees
}

#[account]
#[derive(InitSpace)]
pub struct KeeperAuthority {
    pub keeper: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Market {
    pub asset_id: [u8; 32],
    pub is_meme_token: bool,
    pub start_ts: i64,
    pub end_ts: i64,
    pub lock_ts: i64,
    pub start_price: i64,
    pub price_expo: i32,
    pub end_price: i64,
    pub total_up_lamports: u64,
    pub total_down_lamports: u64,
    pub total_up_bettors: u32,
    pub total_down_bettors: u32,
    pub state: MarketState,
    pub outcome: MarketOutcome,
    pub keeper: Pubkey,
    pub vault_bump: u8,
    pub bump: u8,
    pub reason: Option<CancelReason>,
}

#[account]
#[derive(InitSpace)]
pub struct Position {
    pub user: Pubkey,
    pub market: Pubkey,
    pub side: Side,
    pub gross_lamports: u64,
    pub net_lamports: u64,
    pub fee_paid: u64,
    pub referral_earned: u64,
    pub referrer: Option<Pubkey>,
    pub claimed: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct ReferralAccount {
    pub referrer: Pubkey,
    pub total_earned_lamports: u64,
    pub claimable_lamports: u64,
    pub total_referrals: u32,
    pub bump: u8,
}

// ENUMS

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum MarketState {
    Open,
    Locked,
    Resolved,
    Cancelled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum MarketOutcome {
    Pending,
    Up,
    Down,
    Cancelled,
    AdminClaim, // New: When only one side has bets, admin claims all
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum Side {
    Up,
    Down,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum CancelReason {
    NoOpposingBets,
    PriceUnchanged,
    OracleFailure,
    Emergency,
}

// EVENTS

#[event]
pub struct ConfigInitialized {
    pub authority: Pubkey,
    pub fee_bps: u16,
    pub referral_share_bps: u16,
    pub min_bet_lamports: u64,
    pub secondary_revenue_receiver: Pubkey,
}

#[event]
pub struct ConfigUpdated {
    pub fee_bps: u16,
    pub referral_share_bps: u16,
    pub min_bet_lamports: u64,
    pub max_staleness_seconds: u64,
    pub paused: bool,
}

#[event]
pub struct KeeperRegistered {
    pub keeper: Pubkey,
}

#[event]
pub struct MarketCreated {
    pub asset_id: [u8; 32],
    pub is_meme_token: bool,
    pub start_ts: i64,
    pub end_ts: i64,
    pub lock_ts: i64,
    pub start_price: i64,
    pub price_expo: i32,
}

#[event]
pub struct MarketResolved {
    pub outcome: MarketOutcome,
    pub start_price: i64,
    pub end_price: i64,
    pub total_up: u64,
    pub total_down: u64,
}

#[event]
pub struct MarketCancelled {
    pub reason: CancelReason,
}

#[event]
pub struct BetPlaced {
    pub user: Pubkey,
    pub side: Side,
    pub gross_lamports: u64,
    pub net_lamports: u64,
    pub fee: u64,
    pub referrer: Option<Pubkey>,
    pub referral_cut: u64,
}

#[event]
pub struct ClaimPaid {
    pub user: Pubkey,
    pub amount: u64,
    pub is_refund: bool,
    pub side: Side,
}

#[event]
pub struct AdminClaimPaid {
    pub market: Pubkey,
    pub amount: u64,
    pub total_pool: u64,
}

// ERROR CODES

#[error_code]
pub enum ErrorCode {
    #[msg("Fee percentage too high")]
    FeeTooHigh,
    #[msg("Referral share percentage too high")]
    ReferralShareTooHigh,
    #[msg("Invalid minimum bet amount")]
    InvalidMinBet,
    #[msg("Invalid staleness threshold")]
    InvalidStaleness,
    #[msg("Platform is paused")]
    PlatformPaused,
    #[msg("Invalid price")]
    InvalidPrice,
    #[msg("Keeper not active")]
    KeeperNotActive,
    #[msg("Market is not open for betting")]
    MarketNotOpen,
    #[msg("Market is not resolvable")]
    MarketNotResolvable,
    #[msg("Market has not ended yet")]
    MarketNotEnded,
    #[msg("Market cannot be cancelled")]
    MarketNotCancellable,
    #[msg("Market is not claimable")]
    MarketNotClaimable,
    #[msg("Betting is closed")]
    BettingClosed,
    #[msg("Bet amount too small")]
    BetTooSmall,
    #[msg("Cannot change betting side")]
    CannotChangeSide,
    #[msg("Already claimed")]
    AlreadyClaimed,
    #[msg("Nothing to claim")]
    NothingToClaim,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Insufficient treasury balance")]
    InsufficientTreasuryBalance,
    #[msg("Invalid price feed")]
    InvalidPriceFeed,
    #[msg("Price data too stale")]
    PriceTooStale,
    #[msg("Price confidence interval too wide")]
    PriceConfidenceTooWide,
    #[msg("Invalid asset ID")]
    InvalidAssetId,
    #[msg("Market not eligible for admin claim")]
    NotAdminClaimMarket,
    #[msg("Unauthorized claim")]
    UnauthorizedClaim,
}