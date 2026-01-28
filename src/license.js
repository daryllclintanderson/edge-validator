/**
 * EdgeValidator License & Usage Tracker
 * Manages tiered license system with usage limits
 * 
 * Patent Pending, Owner Daryll Clint Anderson
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

// Configuration
const CONFIG_DIR = path.join(os.homedir(), '.edgevalidator');
const USAGE_FILE = path.join(CONFIG_DIR, 'usage.json');
const LICENSE_FILE = path.join(CONFIG_DIR, 'license.json');

// Tier Configuration
const TIERS = {
    free: {
        name: 'Free',
        dailyLimit: 5,
        fileLimit: 10,
        totalLimit: null,  // Daily reset, no total
        price: 0
    },
    starter: {
        name: 'Starter',
        dailyLimit: null,  // No daily limit
        fileLimit: 50,
        totalLimit: 100,   // 100 total validations
        price: 19
    },
    pro: {
        name: 'Pro',
        dailyLimit: null,
        fileLimit: 500,
        totalLimit: 500,   // 500 total validations
        price: 49
    },
    unlimited: {
        name: 'Unlimited',
        dailyLimit: null,
        fileLimit: Infinity,
        totalLimit: Infinity,
        price: 149
    }
};

// License key prefixes for each tier
const TIER_PREFIXES = {
    'EVS': 'starter',    // EV-Starter
    'EVP': 'pro',        // EV-Pro  
    'EVU': 'unlimited'   // EV-Unlimited
};

// ANSI colors for output
const colors = {
    reset: '\x1b[0m',
    yellow: '\x1b[33m',
    cyan: '\x1b[36m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
};

class LicenseManager {
    constructor() {
        this.ensureConfigDir();
        this.usage = this.loadUsage();
        this.licenseData = this.loadLicense();
    }

    ensureConfigDir() {
        if (!fs.existsSync(CONFIG_DIR)) {
            fs.mkdirSync(CONFIG_DIR, { recursive: true });
        }
    }

    loadUsage() {
        try {
            if (fs.existsSync(USAGE_FILE)) {
                return JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8'));
            }
        } catch (e) {
            // Corrupted file, start fresh
        }
        return { 
            date: this.getToday(), 
            dailyCount: 0,
            totalCount: 0 
        };
    }

    saveUsage() {
        fs.writeFileSync(USAGE_FILE, JSON.stringify(this.usage, null, 2));
    }

    loadLicense() {
        try {
            if (fs.existsSync(LICENSE_FILE)) {
                const data = JSON.parse(fs.readFileSync(LICENSE_FILE, 'utf8'));
                if (this.validateLicenseKey(data.key)) {
                    return data;
                }
            }
        } catch (e) {
            // No valid license
        }
        return null;
    }

    saveLicense(data) {
        fs.writeFileSync(LICENSE_FILE, JSON.stringify(data, null, 2));
    }

    getToday() {
        return new Date().toISOString().split('T')[0];
    }

    /**
     * Validate license key format and checksum
     * Format: EVX-XXXX-XXXX-XXXX-XXXX (X = tier prefix letter)
     */
    validateLicenseKey(key) {
        if (!key) return false;
        
        // Pattern: EVS/EVP/EVU-XXXX-XXXX-XXXX-XXXX
        const pattern = /^EV[SPU]-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
        if (!pattern.test(key)) return false;
        
        // Checksum validation (last 4 chars are checksum of first parts)
        const parts = key.split('-');
        const prefix = parts[0];
        const data = prefix + parts[1] + parts[2] + parts[3];
        const checksum = crypto.createHash('md5')
            .update(data + 'EdgeValidator2026')
            .digest('hex')
            .substring(0, 4)
            .toUpperCase();
        
        return parts[4] === checksum;
    }

    /**
     * Get tier from license key prefix
     */
    getTierFromKey(key) {
        if (!key) return 'free';
        const prefix = key.substring(0, 3);
        return TIER_PREFIXES[prefix] || 'free';
    }

    /**
     * Generate a valid license key for a specific tier
     * @param {string} tier - 'starter', 'pro', or 'unlimited'
     */
    static generateLicenseKey(tier = 'starter') {
        const prefixMap = {
            'starter': 'EVS',
            'pro': 'EVP',
            'unlimited': 'EVU'
        };
        
        const prefix = prefixMap[tier] || 'EVS';
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        
        const randomGroup = () => {
            let result = '';
            for (let i = 0; i < 4; i++) {
                result += chars.charAt(Math.floor(Math.random() * chars.length));
            }
            return result;
        };
        
        const g1 = randomGroup();
        const g2 = randomGroup();
        const g3 = randomGroup();
        const data = prefix + g1 + g2 + g3;
        const checksum = crypto.createHash('md5')
            .update(data + 'EdgeValidator2026')
            .digest('hex')
            .substring(0, 4)
            .toUpperCase();
        
        return `${prefix}-${g1}-${g2}-${g3}-${checksum}`;
    }

    /**
     * Generate multiple keys (for batch sales)
     */
    static generateBatchKeys(tier, count) {
        const keys = [];
        for (let i = 0; i < count; i++) {
            keys.push(LicenseManager.generateLicenseKey(tier));
        }
        return keys;
    }

    getCurrentTier() {
        if (!this.licenseData) return 'free';
        return this.getTierFromKey(this.licenseData.key);
    }

    getTierConfig() {
        return TIERS[this.getCurrentTier()];
    }

    isPaid() {
        return this.licenseData !== null;
    }

    getRemainingValidations() {
        const tier = this.getTierConfig();
        const tierName = this.getCurrentTier();
        
        // Free tier: daily limit
        if (tierName === 'free') {
            if (this.usage.date !== this.getToday()) {
                this.usage = { date: this.getToday(), dailyCount: 0, totalCount: this.usage.totalCount || 0 };
                this.saveUsage();
            }
            return Math.max(0, tier.dailyLimit - this.usage.dailyCount);
        }
        
        // Unlimited tier
        if (tier.totalLimit === Infinity) {
            return Infinity;
        }
        
        // Paid tiers with total limit
        const usedOnLicense = this.licenseData?.usageCount || 0;
        return Math.max(0, tier.totalLimit - usedOnLicense);
    }

    getFileLimit() {
        return this.getTierConfig().fileLimit;
    }

    /**
     * Check if user can run validation
     */
    checkUsage() {
        const tier = this.getCurrentTier();
        const tierConfig = this.getTierConfig();
        const remaining = this.getRemainingValidations();
        
        if (remaining <= 0) {
            const upgradeMsg = tier === 'free' 
                ? 'Upgrade to continue validating:'
                : 'Your license has been fully used. Upgrade for more:';
            
            return {
                allowed: false,
                tier: tier,
                message: `
${colors.yellow}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}
${colors.red}${colors.bold}  ${tierConfig.name} limit reached!${colors.reset}

  ${colors.cyan}${upgradeMsg}${colors.reset}
  
  ${colors.dim}Starter ($19)${colors.reset}  - 100 validations, 50 files each
  ${colors.dim}Pro ($49)${colors.reset}      - 500 validations, 500 files each  
  ${colors.dim}Unlimited ($149)${colors.reset} - Unlimited forever

  ${colors.bold}→${colors.reset} https://andersonsys.gumroad.com

${tier === 'free' ? `  ${colors.dim}Or wait until tomorrow for free validations to reset.${colors.reset}\n` : ''}${colors.yellow}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}
`
            };
        }

        return { 
            allowed: true, 
            tier: tier,
            remaining: remaining,
            fileLimit: tierConfig.fileLimit,
            message: null 
        };
    }

    /**
     * Record a validation usage
     */
    recordUsage() {
        const tier = this.getCurrentTier();
        
        // Update daily count (for free tier)
        if (this.usage.date !== this.getToday()) {
            this.usage.date = this.getToday();
            this.usage.dailyCount = 0;
        }
        this.usage.dailyCount++;
        this.usage.totalCount = (this.usage.totalCount || 0) + 1;
        this.saveUsage();
        
        // Update license usage count (for paid tiers)
        if (this.licenseData && tier !== 'unlimited') {
            this.licenseData.usageCount = (this.licenseData.usageCount || 0) + 1;
            this.licenseData.lastUsed = new Date().toISOString();
            this.saveLicense(this.licenseData);
        }
    }

    /**
     * Get status message
     */
    getStatusMessage() {
        const tier = this.getCurrentTier();
        const tierConfig = this.getTierConfig();
        const remaining = this.getRemainingValidations();
        
        if (tier === 'unlimited') {
            return `${colors.green}✔ EdgeValidator Unlimited${colors.reset} - Unlimited validations forever`;
        }
        
        if (tier === 'free') {
            return `${colors.dim}Free tier: ${remaining}/${tierConfig.dailyLimit} validations remaining today${colors.reset}
${colors.dim}Upgrade at: https://andersonsys.gumroad.com${colors.reset}`;
        }
        
        // Paid tier with limit
        const used = this.licenseData?.usageCount || 0;
        const percentage = Math.round((used / tierConfig.totalLimit) * 100);
        
        return `${colors.green}✔ EdgeValidator ${tierConfig.name}${colors.reset}
${colors.dim}Used: ${used}/${tierConfig.totalLimit} validations (${percentage}%)${colors.reset}
${colors.dim}Remaining: ${remaining} validations${colors.reset}`;
    }

    /**
     * Activate a license key
     */
    activateLicense(key) {
        key = key.toUpperCase().trim();
        
        if (!this.validateLicenseKey(key)) {
            return { 
                success: false, 
                message: `${colors.red}✖ Invalid license key.${colors.reset} Please check and try again.

  Valid format: EVS-XXXX-XXXX-XXXX-XXXX (Starter)
                EVP-XXXX-XXXX-XXXX-XXXX (Pro)
                EVU-XXXX-XXXX-XXXX-XXXX (Unlimited)`
            };
        }
        
        const tier = this.getTierFromKey(key);
        const tierConfig = TIERS[tier];
        
        this.licenseData = {
            key: key,
            tier: tier,
            activatedAt: new Date().toISOString(),
            usageCount: 0
        };
        this.saveLicense(this.licenseData);
        
        const limitMsg = tier === 'unlimited' 
            ? 'Unlimited validations forever!'
            : `${tierConfig.totalLimit} validations, ${tierConfig.fileLimit} files per validation`;
        
        return { 
            success: true, 
            message: `${colors.green}✔ License activated successfully!${colors.reset}

  ${colors.bold}Plan:${colors.reset} EdgeValidator ${tierConfig.name}
  ${colors.bold}Includes:${colors.reset} ${limitMsg}
  
  Run ${colors.cyan}edge-validator --status${colors.reset} anytime to check remaining usage.`
        };
    }

    /**
     * Deactivate license
     */
    deactivateLicense() {
        if (fs.existsSync(LICENSE_FILE)) {
            fs.unlinkSync(LICENSE_FILE);
        }
        this.licenseData = null;
        return { 
            success: true, 
            message: `${colors.dim}License deactivated. You're now on the free tier.${colors.reset}` 
        };
    }
}

// Export constants for CLI
const FREE_FILE_LIMIT = TIERS.free.fileLimit;

module.exports = { LicenseManager, TIERS, FREE_FILE_LIMIT };

// Patent Pending, Owner Daryll Clint Anderson
